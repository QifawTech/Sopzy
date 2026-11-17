import 'dart:async';

import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_foreground_task/flutter_foreground_task.dart';
import 'package:geolocator/geolocator.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../data/datasources/delivery_datasource.dart';
import '../../data/models/delivery_order.dart';
import '../../location_task.dart';

/// Prefs key for the rider's own Online intent. Server flag can pause
/// (location off) but intent survives restart until he taps OFF.
const _kOnlineIntentKey = 'rider_online_intent';

abstract class DeliveryEvent extends Equatable {
  const DeliveryEvent();
  @override
  List<Object?> get props => [];
}

class DeliveriesLoadRequested extends DeliveryEvent {}

class AvailabilityToggled extends DeliveryEvent {
  final bool available;
  const AvailabilityToggled(this.available);
  @override
  List<Object?> get props => [available];
}

class DeliveryCompleted extends DeliveryEvent {
  final String orderId;
  final String otp;
  const DeliveryCompleted(this.orderId, this.otp);
  @override
  List<Object?> get props => [orderId, otp];
}

class DeliveryAcceptRequested extends DeliveryEvent {
  final String orderId;
  const DeliveryAcceptRequested(this.orderId);
  @override
  List<Object?> get props => [orderId];
}

class DeliveryRejectRequested extends DeliveryEvent {
  final String orderId;
  const DeliveryRejectRequested(this.orderId);
  @override
  List<Object?> get props => [orderId];
}

class TripAcceptRequested extends DeliveryEvent {
  final String tripId;
  const TripAcceptRequested(this.tripId);
  @override
  List<Object?> get props => [tripId];
}

class TripRejectRequested extends DeliveryEvent {
  final String tripId;
  const TripRejectRequested(this.tripId);
  @override
  List<Object?> get props => [tripId];
}

class TripStopPickupRequested extends DeliveryEvent {
  final String tripId;
  final String stopId;
  const TripStopPickupRequested(this.tripId, this.stopId);
  @override
  List<Object?> get props => [tripId, stopId];
}

class TripCompleted extends DeliveryEvent {
  final String tripId;
  final String otp;
  const TripCompleted(this.tripId, this.otp);
  @override
  List<Object?> get props => [tripId, otp];
}

class AvailabilitySynced extends DeliveryEvent {
  final bool available;
  const AvailabilitySynced(this.available);
  @override
  List<Object?> get props => [available];
}

class LocationServiceChanged extends DeliveryEvent {
  final bool enabled;
  const LocationServiceChanged(this.enabled);
  @override
  List<Object?> get props => [enabled];
}

abstract class DeliveryState extends Equatable {
  const DeliveryState();
  @override
  List<Object?> get props => [];
}

class DeliveryInitial extends DeliveryState {}

class DeliveryLoading extends DeliveryState {}

class DeliveryLoaded extends DeliveryState {
  final List<DeliveryOrderModel> orders;
  final List<DeliveryTripModel> trips;
  final bool isAvailable;
  final bool busy;
  final String? notice;
  const DeliveryLoaded({
    required this.orders,
    required this.isAvailable,
    this.trips = const [],
    this.busy = false,
    this.notice,
  });
  @override
  List<Object?> get props => [orders, trips, isAvailable, busy, notice];
}

class DeliveryError extends DeliveryState {
  final String message;
  const DeliveryError(this.message);
  @override
  List<Object?> get props => [message];
}

class DeliveryBloc extends Bloc<DeliveryEvent, DeliveryState> {
  final DeliveryOrderDataSource dataSource;
  Timer? _pollTimer;
  StreamSubscription<Position>? _posSub;
  StreamSubscription<ServiceStatus>? _svcSub;
  Timer? _beatTimer;
  DateTime? _lastPost;
  double? _lastLat;
  double? _lastLng;
  bool _intentOnline = false;
  bool _sharing = false;

  DeliveryBloc({required this.dataSource}) : super(DeliveryInitial()) {
    on<DeliveriesLoadRequested>(_onLoad);
    on<AvailabilityToggled>(_onToggle);
    on<DeliveryCompleted>(_onComplete);
    on<DeliveryAcceptRequested>(_onAccept);
    on<DeliveryRejectRequested>(_onReject);
    on<TripAcceptRequested>(_onTripAccept);
    on<TripRejectRequested>(_onTripReject);
    on<TripStopPickupRequested>(_onTripPickup);
    on<TripCompleted>(_onTripComplete);
    on<AvailabilitySynced>(_onSynced);
    on<LocationServiceChanged>(_onServiceChanged);
    _watchServiceStatus();
    _restoreIntent();
  }

  Future<void> _saveIntent(bool value) async {
    _intentOnline = value;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setBool(_kOnlineIntentKey, value);
    } catch (_) {}
  }

  /// App reopened: intent survives. Server said OFF but rider never tapped
  /// OFF = paused state. Try going online again, no tap needed.
  Future<void> _restoreIntent() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      if (prefs.getBool(_kOnlineIntentKey) ?? false) {
        _intentOnline = true;
        add(const AvailabilityToggled(true));
      }
    } catch (_) {}
  }

  /// Location master switch watched. OFF = offers pause, switch stays ON.
  /// Back ON = resume automatically.
  void _watchServiceStatus() {
    try {
      _svcSub = Geolocator.getServiceStatusStream().listen((status) {
        if (isClosed) return;
        add(LocationServiceChanged(status == ServiceStatus.enabled));
      });
    } catch (_) {}
  }

  Future<void> _onServiceChanged(
    LocationServiceChanged event,
    Emitter<DeliveryState> emit,
  ) async {
    final current = state;
    final orders = current is DeliveryLoaded
        ? current.orders
        : <DeliveryOrderModel>[];
    if (!event.enabled) {
      if (!_intentOnline) return;
      await _stopLiveSharing();
      try {
        if (_lastLat != null && _lastLng != null) {
          await dataSource.shareLocation(
            lat: _lastLat!,
            lng: _lastLng!,
            isAvailable: false,
          );
        }
      } catch (_) {}
      emit(
        DeliveryLoaded(
          orders: orders,
          trips: current is DeliveryLoaded ? current.trips : const [],
          isAvailable: true,
          notice: 'Location off, offers paused',
        ),
      );
    } else {
      if (!_intentOnline || isClosed) return;
      add(const AvailabilityToggled(true));
    }
  }

  void _onSynced(AvailabilitySynced event, Emitter<DeliveryState> emit) {
    final current = state;
    if (current is! DeliveryLoaded || current.busy) return;
    if (current.isAvailable == event.available) return;
    // Server OFF but rider never tapped OFF = paused (location was off).
    // Keep his switch ON and try resume instead of flipping him offline.
    if (!event.available && _intentOnline) {
      add(const AvailabilityToggled(true));
      return;
    }
    // Never show Online from the server flag alone. Only live sharing counts.
    if (event.available && !_sharing) return;
    emit(
      DeliveryLoaded(
        orders: current.orders,
        trips: current.trips,
        isAvailable: event.available,
      ),
    );
  }

  Future<void> _onLoad(
    DeliveriesLoadRequested event,
    Emitter<DeliveryState> emit,
  ) async {
    final previous = state is DeliveryLoaded ? state as DeliveryLoaded : null;
    // First open shows loader. Background polls (every 10s) keep the old
    // list on screen and swap quietly, like Swiggy. No blink.
    if (previous == null) emit(DeliveryLoading());
    try {
      final orders = await dataSource.myDeliveries();
      var trips = previous?.trips ?? <DeliveryTripModel>[];
      try {
        trips = await dataSource.myTrips();
      } catch (_) {}
      emit(
        DeliveryLoaded(
          orders: orders,
          trips: trips,
          isAvailable: previous?.isAvailable ?? false,
        ),
      );
    } catch (e) {
      if (previous == null) emit(DeliveryError(e.toString()));
    }
    _pollTimer?.cancel();
    _pollTimer = Timer.periodic(const Duration(seconds: 10), (_) {
      if (!isClosed) add(DeliveriesLoadRequested());
    });
  }

  Future<void> _stopLiveSharing() async {
    _sharing = false;
    await _posSub?.cancel();
    _posSub = null;
    _beatTimer?.cancel();
    _beatTimer = null;
    try {
      await FlutterForegroundTask.stopService();
    } catch (_) {}
  }

  Future<void> _postBeat(double lat, double lng) async {
    _lastPost = DateTime.now();
    _lastLat = lat;
    _lastLng = lng;
    try {
      await dataSource.shareLocation(lat: lat, lng: lng);
    } catch (_) {}
  }

  void _startLiveSharing() {
    // Beat on every 10m move, fastest 5s. Like Swiggy. Still = silent.
    _sharing = true;
    _posSub?.cancel();
    _posSub =
        Geolocator.getPositionStream(
          locationSettings: const LocationSettings(
            accuracy: LocationAccuracy.high,
            distanceFilter: 10,
          ),
        ).listen((pos) async {
          final now = DateTime.now();
          if (_lastPost != null &&
              now.difference(_lastPost!) < const Duration(seconds: 5))
            return;
          await _postBeat(pos.latitude, pos.longitude);
        });
    // Heartbeat every 60s while still, so server + customer see LIVE presence.
    _beatTimer?.cancel();
    _beatTimer = Timer.periodic(const Duration(seconds: 60), (_) async {
      if (_lastLat == null || _lastLng == null) return;
      final last = _lastPost;
      if (last != null &&
          DateTime.now().difference(last) < const Duration(seconds: 60))
        return;
      await _postBeat(_lastLat!, _lastLng!);
    });
  }

  Future<void> _onToggle(
    AvailabilityToggled event,
    Emitter<DeliveryState> emit,
  ) async {
    final current = state;
    final orders = current is DeliveryLoaded
        ? current.orders
        : <DeliveryOrderModel>[];
    if (!event.available) {
      await _saveIntent(false);
      await _stopLiveSharing();
      try {
        if (_lastLat != null && _lastLng != null) {
          await dataSource.shareLocation(
            lat: _lastLat!,
            lng: _lastLng!,
            isAvailable: false,
          );
        }
      } catch (_) {}
      emit(
        DeliveryLoaded(
          orders: orders,
          trips: current is DeliveryLoaded ? current.trips : const [],
          isAvailable: false,
        ),
      );
      return;
    }
    emit(
      DeliveryLoaded(
        orders: orders,
        trips: current is DeliveryLoaded ? current.trips : const [],
        isAvailable: false,
        busy: true,
      ),
    );
    try {
      final serviceOn = await Geolocator.isLocationServiceEnabled();
      if (!serviceOn) throw Exception('Turn on location services first');
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        throw Exception('Location permission is required to go available');
      }
      final pos =
          await Geolocator.getCurrentPosition(
            locationSettings: const LocationSettings(
              accuracy: LocationAccuracy.medium,
            ),
          ).timeout(
            const Duration(seconds: 20),
            onTimeout: () => throw TimeoutException(
              'GPS fix timed out. Go outside or turn on High accuracy location.',
            ),
          );
      _lastLat = pos.latitude;
      _lastLng = pos.longitude;
      _lastPost = DateTime.now();
      await dataSource.shareLocation(
        lat: pos.latitude,
        lng: pos.longitude,
        isAvailable: true,
      );
      // Bell notice + stay alive with screen off. Best effort on web.
      try {
        final notif = await FlutterForegroundTask.checkNotificationPermission();
        if (notif != NotificationPermission.granted) {
          await FlutterForegroundTask.requestNotificationPermission();
        }
        await FlutterForegroundTask.startService(
          serviceTypes: [ForegroundServiceTypes.location],
          notificationTitle: 'Sopzy Delivery',
          notificationText: 'Sharing live location with customers',
          callback: startLocationTask,
        );
      } catch (_) {}
      _startLiveSharing();
      await _saveIntent(true);
      emit(
        DeliveryLoaded(
          orders: orders,
          trips: current is DeliveryLoaded ? current.trips : const [],
          isAvailable: true,
        ),
      );
    } catch (e) {
      emit(
        DeliveryLoaded(
          orders: orders,
          trips: current is DeliveryLoaded ? current.trips : const [],
          isAvailable: false,
          notice: e.toString(),
        ),
      );
    }
  }

  Future<void> _onComplete(
    DeliveryCompleted event,
    Emitter<DeliveryState> emit,
  ) async {
    final current = state;
    if (current is! DeliveryLoaded) return;
    emit(
      DeliveryLoaded(
        orders: current.orders,
        trips: current.trips,
        isAvailable: current.isAvailable,
        busy: true,
      ),
    );
    try {
      await dataSource.completeOrder(orderId: event.orderId, otp: event.otp);
      final orders = await dataSource.myDeliveries();
      emit(
        DeliveryLoaded(
          orders: orders,
          trips: current.trips,
          isAvailable: current.isAvailable,
          notice: 'Delivered',
        ),
      );
    } catch (e) {
      emit(
        DeliveryLoaded(
          orders: current.orders,
          trips: current.trips,
          isAvailable: current.isAvailable,
          notice: e.toString(),
        ),
      );
    }
  }

  Future<void> _onAccept(
    DeliveryAcceptRequested event,
    Emitter<DeliveryState> emit,
  ) async {
    final current = state;
    if (current is! DeliveryLoaded) return;
    emit(
      DeliveryLoaded(
        orders: current.orders,
        trips: current.trips,
        isAvailable: current.isAvailable,
        busy: true,
      ),
    );
    try {
      await dataSource.acceptOrder(event.orderId);
      final orders = await dataSource.myDeliveries();
      emit(
        DeliveryLoaded(
          orders: orders,
          trips: current.trips,
          isAvailable: current.isAvailable,
          notice: 'Accepted',
        ),
      );
    } catch (e) {
      emit(
        DeliveryLoaded(
          orders: current.orders,
          trips: current.trips,
          isAvailable: current.isAvailable,
          notice: e.toString(),
        ),
      );
    }
  }

  Future<void> _onReject(
    DeliveryRejectRequested event,
    Emitter<DeliveryState> emit,
  ) async {
    final current = state;
    if (current is! DeliveryLoaded) return;
    try {
      await dataSource.rejectOrder(event.orderId);
      final orders = await dataSource.myDeliveries();
      emit(
        DeliveryLoaded(
          orders: orders,
          trips: current.trips,
          isAvailable: current.isAvailable,
          notice: 'Passed to next rider',
        ),
      );
    } catch (e) {
      emit(
        DeliveryLoaded(
          orders: current.orders,
          trips: current.trips,
          isAvailable: current.isAvailable,
          notice: e.toString(),
        ),
      );
    }
  }

  Future<List<DeliveryTripModel>> _freshTrips(
    List<DeliveryTripModel> fallback,
  ) async {
    try {
      return await dataSource.myTrips();
    } catch (_) {
      return fallback;
    }
  }

  Future<void> _onTripAccept(
    TripAcceptRequested event,
    Emitter<DeliveryState> emit,
  ) async {
    final current = state;
    if (current is! DeliveryLoaded) return;
    emit(
      DeliveryLoaded(
        orders: current.orders,
        trips: current.trips,
        isAvailable: current.isAvailable,
        busy: true,
      ),
    );
    try {
      await dataSource.acceptTrip(event.tripId);
      final trips = await _freshTrips(current.trips);
      emit(
        DeliveryLoaded(
          orders: current.orders,
          trips: trips,
          isAvailable: current.isAvailable,
          notice: 'Trip accepted',
        ),
      );
    } catch (e) {
      emit(
        DeliveryLoaded(
          orders: current.orders,
          trips: current.trips,
          isAvailable: current.isAvailable,
          notice: e.toString(),
        ),
      );
    }
  }

  Future<void> _onTripReject(
    TripRejectRequested event,
    Emitter<DeliveryState> emit,
  ) async {
    final current = state;
    if (current is! DeliveryLoaded) return;
    try {
      await dataSource.rejectTrip(event.tripId);
      final trips = await _freshTrips(current.trips);
      emit(
        DeliveryLoaded(
          orders: current.orders,
          trips: trips,
          isAvailable: current.isAvailable,
          notice: 'Passed to next rider',
        ),
      );
    } catch (e) {
      emit(
        DeliveryLoaded(
          orders: current.orders,
          trips: current.trips,
          isAvailable: current.isAvailable,
          notice: e.toString(),
        ),
      );
    }
  }

  Future<void> _onTripPickup(
    TripStopPickupRequested event,
    Emitter<DeliveryState> emit,
  ) async {
    final current = state;
    if (current is! DeliveryLoaded) return;
    emit(
      DeliveryLoaded(
        orders: current.orders,
        trips: current.trips,
        isAvailable: current.isAvailable,
        busy: true,
      ),
    );
    try {
      await dataSource.pickupTripStop(
        tripId: event.tripId,
        stopId: event.stopId,
      );
      final trips = await _freshTrips(current.trips);
      emit(
        DeliveryLoaded(
          orders: current.orders,
          trips: trips,
          isAvailable: current.isAvailable,
          notice: 'Stop picked up',
        ),
      );
    } catch (e) {
      emit(
        DeliveryLoaded(
          orders: current.orders,
          trips: current.trips,
          isAvailable: current.isAvailable,
          notice: e.toString(),
        ),
      );
    }
  }

  Future<void> _onTripComplete(
    TripCompleted event,
    Emitter<DeliveryState> emit,
  ) async {
    final current = state;
    if (current is! DeliveryLoaded) return;
    emit(
      DeliveryLoaded(
        orders: current.orders,
        trips: current.trips,
        isAvailable: current.isAvailable,
        busy: true,
      ),
    );
    try {
      await dataSource.completeTrip(tripId: event.tripId, otp: event.otp);
      final trips = await _freshTrips(current.trips);
      emit(
        DeliveryLoaded(
          orders: current.orders,
          trips: trips,
          isAvailable: current.isAvailable,
          notice: 'Delivered',
        ),
      );
    } catch (e) {
      emit(
        DeliveryLoaded(
          orders: current.orders,
          trips: current.trips,
          isAvailable: current.isAvailable,
          notice: e.toString(),
        ),
      );
    }
  }

  @override
  Future<void> close() {
    _pollTimer?.cancel();
    _posSub?.cancel();
    _svcSub?.cancel();
    _beatTimer?.cancel();
    return super.close();
  }
}
