import 'dart:async';
import 'dart:convert';

import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:livekit_client/livekit_client.dart';
import 'package:permission_handler/permission_handler.dart';

import '../../../core/location/device_location.dart';
import '../../../data/datasources/voice_token_datasource.dart';

// --- Discovery results -------------------------------------------------------

/// One shop the discovery agent found for the dish the customer asked for, as
/// returned by Sopzy's /voice-agent/discover/dish (nearest + most ordered first).
class DiscoveredShop extends Equatable {
  /// The store's slug, which is what opens its StoreScreen.
  final String storeId;
  final String name;

  /// Null when the shop or the caller has no usable location.
  final double? distanceKm;
  final int orderCount;
  final double cheapest;
  final List<String> items;

  /// Rupee value of the meal coupon this customer holds at this shop, 0 when
  /// they hold none. The agent speaks it; the card badges it.
  final double mealCoupon;

  /// True when they hold a free-delivery coupon at this shop.
  final bool deliveryCoupon;

  const DiscoveredShop({
    required this.storeId,
    required this.name,
    this.distanceKm,
    this.orderCount = 0,
    this.cheapest = 0,
    this.items = const [],
    this.mealCoupon = 0,
    this.deliveryCoupon = false,
  });

  bool get hasCoupon => mealCoupon > 0 || deliveryCoupon;

  /// Null for an entry missing what a card needs (a slug to open, a name to show).
  static DiscoveredShop? fromJson(Map json) {
    final storeId = json['store_id'];
    final name = json['name'];
    if (storeId is! String || storeId.isEmpty || name is! String) return null;
    final distance = json['distance_km'];
    final cheapest = json['cheapest'];
    final orders = json['order_count'];
    final items = json['items'];
    final meal = json['meal_coupon'];
    return DiscoveredShop(
      storeId: storeId,
      name: name,
      distanceKm: distance is num ? distance.toDouble() : null,
      orderCount: orders is num ? orders.toInt() : 0,
      cheapest: cheapest is num ? cheapest.toDouble() : 0,
      items: items is List ? items.whereType<String>().toList() : const [],
      // Absent for a build talking to an older Sopzy, which simply means no
      // badge -- never a crash.
      mealCoupon: meal is num ? meal.toDouble() : 0,
      deliveryCoupon: json['delivery_coupon'] == true,
    );
  }

  /// Picks the dish-search result out of a message on the call's data channel.
  ///
  /// The agent publishes every tool result to the room as
  /// {"type":"debug","event":"tool_result","function":...,"result":{...}}. Only
  /// find_dish_nearby's carries shops; anything else -- another tool, another
  /// kind of message, bytes that are not JSON -- returns null and is ignored.
  ///
  /// This rides on the platform's debug broadcast, so if that broadcast is ever
  /// removed the cards stop appearing (the spoken answer is unaffected).
  static List<DiscoveredShop>? fromToolResult(List<int> data) {
    try {
      final msg = jsonDecode(utf8.decode(data));
      if (msg is! Map ||
          msg['type'] != 'debug' ||
          msg['event'] != 'tool_result' ||
          msg['function'] != 'find_dish_nearby') {
        return null;
      }
      final result = msg['result'];
      if (result is! Map) return null;
      final shops = result['shops'];
      if (shops is! List) return null;
      return shops
          .whereType<Map>()
          .map(DiscoveredShop.fromJson)
          .whereType<DiscoveredShop>()
          .toList();
    } catch (_) {
      return null;
    }
  }

  @override
  List<Object?> get props => [
        storeId,
        name,
        distanceKm,
        orderCount,
        cheapest,
        items,
        mealCoupon,
        deliveryCoupon,
      ];
}

// --- Events ------------------------------------------------------------------

abstract class VoiceEvent extends Equatable {
  const VoiceEvent();
  @override
  List<Object?> get props => [];
}

/// The customer tapped the button.
///
/// With a [slug] it is an in-store call: the slug is the only thing that tells
/// the agent which menu it is talking about. With none it is a discovery call
/// from the home screen; [customerName] lets the agent greet them by name.
class VoiceStartRequested extends VoiceEvent {
  final String? slug;
  final String? customerName;

  /// Discovery only: lets Sopzy rank the shops this customer holds a coupon
  /// for first, and name the coupon out loud. Null simply means no coupon
  /// ranking -- the search still works.
  final String? customerId;
  const VoiceStartRequested(this.slug, {this.customerName, this.customerId});
  @override
  List<Object?> get props => [slug, customerName, customerId];
}

class VoiceStopRequested extends VoiceEvent {
  const VoiceStopRequested();
}

/// The customer closed the shop cards, or picked one.
class VoiceShopsDismissed extends VoiceEvent {
  const VoiceShopsDismissed();
}

class _VoiceShopsReceived extends VoiceEvent {
  final List<DiscoveredShop> shops;
  const _VoiceShopsReceived(this.shops);
  @override
  List<Object?> get props => [shops];
}

class _VoiceConnected extends VoiceEvent {
  const _VoiceConnected();
}

class _VoiceSpeakingChanged extends VoiceEvent {
  final bool agentSpeaking;
  const _VoiceSpeakingChanged(this.agentSpeaking);
  @override
  List<Object?> get props => [agentSpeaking];
}

class _VoiceEnded extends VoiceEvent {
  const _VoiceEnded();
}

class _VoiceFailed extends VoiceEvent {
  final String message;
  const _VoiceFailed(this.message);
  @override
  List<Object?> get props => [message];
}

// --- States ------------------------------------------------------------------

abstract class VoiceState extends Equatable {
  const VoiceState();
  @override
  List<Object?> get props => [];
}

/// No call. [shops] outlives the call on purpose: the agent tells the customer
/// to tap a shop, and plenty of people hang up first and tap after.
class VoiceIdle extends VoiceState {
  final List<DiscoveredShop> shops;
  const VoiceIdle({this.shops = const []});
  @override
  List<Object?> get props => [shops];
}

class VoiceConnecting extends VoiceState {
  const VoiceConnecting();
}

class VoiceLive extends VoiceState {
  final bool agentSpeaking;

  /// The latest dish-search result, shown as cards. Always empty in a store.
  final List<DiscoveredShop> shops;
  const VoiceLive({this.agentSpeaking = false, this.shops = const []});
  @override
  List<Object?> get props => [agentSpeaking, shops];
}

/// The microphone was refused. [permanent] means the system will not ask again,
/// so the only way forward is the app's settings page.
class VoiceDenied extends VoiceState {
  final bool permanent;
  const VoiceDenied({required this.permanent});
  @override
  List<Object?> get props => [permanent];
}

class VoiceFailure extends VoiceState {
  final String message;
  const VoiceFailure(this.message);
  @override
  List<Object?> get props => [message];
}

// --- Bloc --------------------------------------------------------------------

/// Owns the call: permission, ticket, LiveKit room, and tearing all of it down.
///
/// One of these is created per screen that mounts the launcher (a store, or the
/// home tab) and closed when that screen is left, which is what guarantees a
/// call cannot outlive the screen that started it. A forgotten room keeps the
/// microphone open and keeps costing money from a screen nobody is looking at.
class VoiceBloc extends Bloc<VoiceEvent, VoiceState> {
  final VoiceTokenDataSource _tokens;
  final DeviceLocation _location;

  Room? _room;
  EventsListener<RoomEvent>? _listener;

  /// The latest dish-search result. Kept here rather than only in the state so
  /// it survives the call ending (see VoiceIdle).
  List<DiscoveredShop> _shops = const [];

  /// How long she must stay quiet before the UI believes she has stopped.
  ///
  /// LiveKit drops a participant out of activeSpeakers in the gaps BETWEEN
  /// words, not just between turns, so the raw signal flickers several times
  /// inside one spoken sentence. Long enough to swallow a gap between words,
  /// short enough that the end of an answer still feels immediate.
  static const _silenceHold = Duration(milliseconds: 700);

  /// Pending "she has stopped" timer; non-null only while she is quiet.
  Timer? _silence;

  VoiceBloc(this._tokens, {DeviceLocation location = const DeviceLocation()})
      : _location = location,
        super(const VoiceIdle()) {
    on<VoiceStartRequested>(_onStart);
    on<VoiceStopRequested>(_onStop);
    on<_VoiceConnected>((_, emit) => emit(VoiceLive(shops: _shops)));
    on<_VoiceSpeakingChanged>((e, emit) {
      final s = state;
      if (s is VoiceLive) {
        emit(VoiceLive(agentSpeaking: e.agentSpeaking, shops: s.shops));
      }
    });
    on<_VoiceShopsReceived>((e, emit) {
      _shops = e.shops;
      final s = state;
      if (s is VoiceLive) {
        emit(VoiceLive(agentSpeaking: s.agentSpeaking, shops: _shops));
      }
    });
    on<VoiceShopsDismissed>((_, emit) {
      _shops = const [];
      final s = state;
      if (s is VoiceLive) {
        emit(VoiceLive(agentSpeaking: s.agentSpeaking));
      } else if (s is VoiceIdle) {
        emit(const VoiceIdle());
      }
    });
    on<_VoiceEnded>((_, emit) async {
      await _teardown();
      emit(VoiceIdle(shops: _shops));
    });
    on<_VoiceFailed>((e, emit) async {
      await _teardown();
      emit(VoiceFailure(e.message));
    });
  }

  bool get isActive => _room != null;

  Future<void> _onStart(VoiceStartRequested e, Emitter<VoiceState> emit) async {
    if (_room != null) return;

    final status = await Permission.microphone.request();
    if (!status.isGranted) {
      emit(VoiceDenied(permanent: status.isPermanentlyDenied));
      return;
    }

    // A new call starts clean: old cards answered the previous question.
    _shops = const [];
    emit(const VoiceConnecting());

    try {
      final slug = e.slug;
      final ticket = (slug != null && slug.isNotEmpty)
          ? await _tokens.fetchToken(slug: slug)
          : await _tokens.fetchToken(
              context: await _discoveryContext(e.customerName, e.customerId));

      final room = Room(
        roomOptions: const RoomOptions(adaptiveStream: true, dynacast: true),
      );
      _room = room;

      // Attached before connect so nothing that happens during the handshake is
      // missed.
      final listener = room.createListener();
      _listener = listener;

      listener
        ..on<ActiveSpeakersChangedEvent>((ev) {
          final me = room.localParticipant?.identity;
          final agentTalking =
              ev.speakers.any((p) => p.identity != me);
          // Rise at once, fall slowly. Taking this signal literally made the
          // avatar snap back to the listening face and the halo blink out
          // several times inside ONE reply, because the gaps between words
          // read as "stopped speaking". Holding the fall for _silenceHold
          // keeps one continuous answer as one continuous "speaking".
          if (agentTalking) {
            _silence?.cancel();
            _silence = null;
            add(const _VoiceSpeakingChanged(true));
          } else {
            // ??= so a run of false events does not keep pushing the deadline
            // further out; the first one starts the clock.
            _silence ??= Timer(_silenceHold, () {
              _silence = null;
              add(const _VoiceSpeakingChanged(false));
            });
          }
        })
        // Only a discovery call's dish search yields shops; every other
        // message (including an in-store call's menu lookups) is ignored.
        ..on<DataReceivedEvent>((ev) {
          final shops = DiscoveredShop.fromToolResult(ev.data);
          if (shops != null) add(_VoiceShopsReceived(shops));
        })
        ..on<RoomDisconnectedEvent>((_) => add(const _VoiceEnded()));

      await room.connect(ticket.livekitUrl, ticket.token);

      // If the screen was left while the handshake was in flight, _room was
      // already cleared by _teardown -- so this room is an orphan and must not
      // be allowed to open a microphone.
      if (_room != room) {
        await room.disconnect();
        await room.dispose();
        return;
      }

      await room.localParticipant?.setMicrophoneEnabled(true);

      // A voice agent is held like a speakerphone call, not pressed to the ear.
      // Best-effort: iOS/Android only, and some devices refuse it.
      try {
        await AudioManager.instance.setSpeakerOutputPreferred(true);
      } catch (_) {}

      add(const _VoiceConnected());
    } on VoiceTokenException catch (err) {
      add(_VoiceFailed(err.message));
    } catch (_) {
      add(const _VoiceFailed('Could not start the call.'));
    }
  }

  Future<void> _onStop(VoiceStopRequested e, Emitter<VoiceState> emit) async {
    await _teardown();
    emit(VoiceIdle(shops: _shops));
  }

  /// What a discovery call carries: who is calling, their id, and where. Any
  /// of them may be missing -- the greeting then skips the name, the dish
  /// search ranks by popularity instead of distance, and without the id it
  /// simply does no coupon ranking. None of them unlocks anything on the
  /// server: the id only lets Sopzy look up that customer's own coupons.
  Future<Map<String, String>> _discoveryContext(
    String? customerName,
    String? customerId,
  ) async {
    final context = <String, String>{};
    final name = customerName?.trim() ?? '';
    if (name.isNotEmpty) context['customer_name'] = name;
    final id = customerId?.trim() ?? '';
    if (id.isNotEmpty) context['customer_id'] = id;
    final here = await _location.current();
    if (here != null) {
      context['lat'] = here.lat.toStringAsFixed(5);
      context['lng'] = here.lng.toStringAsFixed(5);
    }
    return context;
  }

  Future<void> _teardown() async {
    // Otherwise a pending fall fires into a dead call and flips the avatar
    // back to speaking-then-listening after everything has been torn down.
    _silence?.cancel();
    _silence = null;

    final room = _room;
    final listener = _listener;
    // Cleared first so a connect still in flight sees the room is no longer
    // the current one and disposes itself.
    _room = null;
    _listener = null;

    try {
      await listener?.dispose();
    } catch (_) {}
    try {
      await room?.disconnect();
    } catch (_) {}
    try {
      await room?.dispose();
    } catch (_) {}
  }

  @override
  Future<void> close() async {
    await _teardown();
    return super.close();
  }
}
