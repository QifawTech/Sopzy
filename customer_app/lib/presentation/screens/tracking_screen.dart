import 'dart:async';
import '../../core/widgets/toast.dart';
import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:web_socket_channel/web_socket_channel.dart';
import '../../core/config/app_config.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/app_image.dart';
import '../../data/datasources/api_client.dart';
import '../../data/datasources/order_datasource.dart';
import '../../data/models/order_models.dart';
import '../blocs/order/order_bloc.dart';
import '../widgets/order_timeline.dart';
import 'full_map_screen.dart';

double _kmBetween(double lat1, double lng1, double lat2, double lng2) {
  const r = 6371.0;
  final dLat = (lat2 - lat1) * math.pi / 180;
  final dLng = (lng2 - lng1) * math.pi / 180;
  final a =
      math.sin(dLat / 2) * math.sin(dLat / 2) +
          math.cos(lat1 * math.pi / 180) *
              math.cos(lat2 * math.pi / 180) *
              math.sin(dLng / 2) *
              math.sin(dLng / 2);
  return 2 * r * math.asin(math.sqrt(a));
}

List<LatLng> _latLngList(dynamic raw) {
  final points = <LatLng>[];
  for (final item in (raw as List? ?? const [])) {
    if (item is List && item.length >= 2) {
      final lat = (item[0] as num?)?.toDouble();
      final lng = (item[1] as num?)?.toDouble();
      if (lat != null && lng != null) points.add(LatLng(lat, lng));
    }
  }
  return points;
}

String _wsBase() {
  var base = AppConfig.apiBaseUrl;
  if (base.endsWith('/api/v1')) base = base.substring(0, base.length - 7);
  if (base.startsWith('https://')) return 'wss://${base.substring(8)}';
  if (base.startsWith('http://')) return 'ws://${base.substring(7)}';
  return base;
}

class TrackingScreen extends StatefulWidget {
  final String orderId;
  const TrackingScreen({super.key, required this.orderId});
  @override
  State<TrackingScreen> createState() => _TrackingScreenState();
}

class _TrackingScreenState extends State<TrackingScreen> {
  Timer? _timer;
  WebSocketChannel? _channel;
  StreamSubscription? _socketSub;
  final _mapController = MapController();

  // Last good snapshot stays on screen if a poll fails. No endless spin.
  CustomerOrderModel? _lastGood;
  // Live values from socket. 10s API poll stays as backup.
  String? _liveStatus;
  // Smooth rider dot: glides toward each new point instead of jumping.
  LatLng? _shownRider;
  LatLng? _targetRider;
  Timer? _glideTimer;
  double? _etaMinutes;
  bool _etaLoading = false;
  DateTime? _etaFetchedAt;

  // Live road polyline rider -> drop, redrawn as the rider moves.
  List<LatLng> _route = const [];
  // Store -> rider leg already covered, drawn orange like the reference.
  List<LatLng> _travelled = const [];
  DateTime? _routeAt;
  LatLng? _routeOrigin;
  bool _routeLoading = false;
  double? _storeLat;
  double? _storeLng;

  @override
  void initState() {
    super.initState();
    context.read<OrderBloc>().add(OrderDetailRequested(widget.orderId));
    _timer = Timer.periodic(const Duration(seconds: 10), (_) {
      if (mounted) {
        context.read<OrderBloc>().add(OrderDetailRequested(widget.orderId));
      }
    });
    _connectLive();
    unawaited(_refreshRoute());
  }

  void _connectLive() {
    try {
      final token = sl<ApiClient>().token;
      if (token == null || token.isEmpty) return;
      final url = Uri.parse(
        '${_wsBase()}/ws/customer/orders/${widget.orderId}?token=$token',
      );
      _channel = WebSocketChannel.connect(url);
      _socketSub = _channel!.stream.listen(
            (raw) => _onLiveMessage(raw),
        onDone: () {},
        onError: (_) {},
      );
    } catch (_) {
      // Socket is a bonus. The 10s poll keeps tracking alive.
    }
  }

  void _onLiveMessage(dynamic raw) {
    try {
      final msg = jsonDecode(raw as String) as Map<String, dynamic>;
      final data = msg['data'] as Map<String, dynamic>?;
      if (data == null) return;
      final status = data['status']?.toString();
      final rlat = (data['rider_lat'] as num?)?.toDouble();
      final rlng = (data['rider_lng'] as num?)?.toDouble();
      if (!mounted) return;
      setState(() {
        if (status != null && status.isNotEmpty) _liveStatus = status;
      });
      if (rlat != null && rlng != null) _glideTo(LatLng(rlat, rlng));
      unawaited(_refreshRoute());
      final order = _lastGood;
      if (order != null) _maybeRefreshEta(order);
    } catch (_) {}
  }

  void _glideTo(LatLng target) {
    if (_shownRider == null) {
      setState(() {
        _shownRider = target;
        _targetRider = target;
      });
      _mapController.move(target, 15);
      return;
    }
    _targetRider = target;
    _glideTimer ??= Timer.periodic(const Duration(milliseconds: 200), (_) {
      final shown = _shownRider;
      final dest = _targetRider;
      if (shown == null || dest == null || !mounted) return;
      const step = 0.25;
      final next = LatLng(
        shown.latitude + (dest.latitude - shown.latitude) * step,
        shown.longitude + (dest.longitude - shown.longitude) * step,
      );
      final left = _kmBetween(
        next.latitude,
        next.longitude,
        dest.latitude,
        dest.longitude,
      );
      setState(() => _shownRider = left < 0.005 ? dest : next);
      _mapController.move(_shownRider!, 15);
      if (left < 0.005) {
        _glideTimer?.cancel();
        _glideTimer = null;
      }
    });
  }

  /// Rider point to draw: smooth live dot first, API point second.
  LatLng? _riderPoint(double? apiLat, double? apiLng) {
    if (_shownRider != null) return _shownRider;
    if (apiLat != null && apiLng != null) {
      final p = LatLng(apiLat, apiLng);
      _shownRider = p;
      _targetRider = p;
      return p;
    }
    return null;
  }

  void _maybeRefreshEta(CustomerOrderModel order) {
    final status = _liveStatus ?? order.status;
    if (status != 'handed_over') return;
    if (order.riderLat == null ||
        order.riderLng == null ||
        order.dropLat == null ||
        order.dropLng == null) {
      return;
    }
    final now = DateTime.now();
    if (_etaFetchedAt != null &&
        now.difference(_etaFetchedAt!) < const Duration(seconds: 25)) {
      return;
    }
    if (_etaLoading) return;
    _etaFetchedAt = now;
    _refreshEta();
  }

  Future<void> _refreshEta() async {
    _etaLoading = true;
    try {
      await sl<ApiClient>().init();
      final data = await sl<ApiClient>().get(
        '/customer/orders/${widget.orderId}/eta',
      );
      final minutes = ((data as Map<String, dynamic>?)?['duration_min'] as num?)
          ?.toDouble();
      if (!mounted) return;
      setState(() => _etaMinutes = minutes);
    } catch (_) {
      return;
    } finally {
      _etaLoading = false;
    }
  }

  Future<void> _refreshRoute() async {
    if (_routeLoading) return;
    final rider = _shownRider;
    final now = DateTime.now();
    if (_routeAt != null &&
        now.difference(_routeAt!) < const Duration(seconds: 15)) {
      if (rider == null || _routeOrigin == null) return;
      final moved = _kmBetween(
        rider.latitude,
        rider.longitude,
        _routeOrigin!.latitude,
        _routeOrigin!.longitude,
      );
      if (moved < 0.03) return;
    }
    _routeLoading = true;
    try {
      await sl<ApiClient>().init();
      final data = await sl<ApiClient>().get(
        '/customer/orders/${widget.orderId}/route',
      );
      final map = data as Map<String, dynamic>?;
      if (!mounted || map == null) return;
      setState(() {
        _route = _latLngList(map['points']);
        _travelled = _latLngList(map['travelled']);
        _routeAt = DateTime.now();
        _routeOrigin = _shownRider;
        _storeLat = (map['store_lat'] as num?)?.toDouble() ?? _storeLat;
        _storeLng = (map['store_lng'] as num?)?.toDouble() ?? _storeLng;
      });
    } catch (_) {
      // Route line is a bonus. Pins and ETA keep working.
    } finally {
      _routeLoading = false;
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    _glideTimer?.cancel();
    _socketSub?.cancel();
    _channel?.sink.close();
    _mapController.dispose();
    super.dispose();
  }

  // ── Headline text ─────────────────────────────────────────────────────

  /// Minutes until the rider arrives. null = not on the way, 0 = at door.
  int? _etaMins(String status, LatLng? rider, double? dropLat, double? dropLng) {
    if (status != 'handed_over' ||
        rider == null ||
        dropLat == null ||
        dropLng == null) {
      return null;
    }
    final km = _kmBetween(rider.latitude, rider.longitude, dropLat, dropLng);
    if (km < 0.2) return 0;
    return _etaMinutes?.ceil() ?? (km / 25 * 60).ceil();
  }

  String _title(String status, int? mins) {
    switch (status) {
      case 'pending':
        return 'Order placed';
      case 'confirmed':
        return 'Order confirmed';
      case 'preparing':
        return 'Preparing your food';
      case 'ready':
        return 'Food is ready';
      case 'handed_over':
        if (mins == null) return 'Rider is on the way';
        if (mins == 0) return 'Rider is at your door';
        return 'Arriving in about $mins min';
      case 'delivered':
        return 'Order delivered';
      case 'cancelled':
      case 'rejected':
        return 'Order cancelled';
      default:
        return status.replaceAll('_', ' ');
    }
  }

  String _subtitle(String status) {
    switch (status) {
      case 'pending':
        return 'Waiting for the restaurant to accept';
      case 'confirmed':
        return 'The restaurant has accepted your order';
      case 'preparing':
        return 'The kitchen is cooking your order';
      case 'ready':
        return 'Waiting for the delivery partner to pick up';
      case 'handed_over':
        return 'Your delivery partner is on the way';
      case 'delivered':
        return 'Hope you enjoyed your meal!';
      case 'cancelled':
      case 'rejected':
        return 'This order was not completed';
      default:
        return '';
    }
  }

  /// Short label for the black badge on the order card.
  String _badge(String status) {
    switch (status) {
      case 'pending':
        return 'Placed';
      case 'confirmed':
        return 'Confirmed';
      case 'preparing':
        return 'Preparing';
      case 'ready':
        return 'Ready';
      case 'handed_over':
        return 'On the way';
      case 'delivered':
        return 'Delivered';
      case 'cancelled':
      case 'rejected':
        return 'Cancelled';
      default:
        return status.replaceAll('_', ' ');
    }
  }

  int _filledSegments(String status) {
    switch (status) {
      case 'pending':
        return 1;
      case 'confirmed':
        return 2;
      case 'preparing':
      case 'ready':
        return 3;
      case 'handed_over':
        return 4;
      case 'delivered':
        return 5;
      default:
        return 0;
    }
  }

  // ── Small pieces ──────────────────────────────────────────────────────

  Widget _roundBtn(IconData icon, VoidCallback onTap) => GestureDetector(
    onTap: onTap,
    child: Container(
      width: 44,
      height: 44,
      decoration: const BoxDecoration(
        shape: BoxShape.circle,
        color: AppColors.white,
        boxShadow: [
          BoxShadow(
            color: Color(0x26000000),
            blurRadius: 10,
            offset: Offset(0, 3),
          ),
        ],
      ),
      child: Icon(icon, size: 20, color: AppColors.navy),
    ),
  );

  Widget _topBar(BuildContext context, {VoidCallback? onFullMap}) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
        child: Row(
          children: [
            _roundBtn(Icons.arrow_back, () => Navigator.of(context).maybePop()),
            const Expanded(
              child: Text(
                'Track Order',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w800,
                  color: AppColors.navy,
                ),
              ),
            ),
            if (onFullMap != null)
              _roundBtn(Icons.fullscreen, onFullMap)
            else
              const SizedBox(width: 44),
          ],
        ),
      ),
    );
  }

  Widget _mapChip(IconData icon, String text) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
    decoration: BoxDecoration(
      color: AppColors.white,
      borderRadius: BorderRadius.circular(20),
      boxShadow: const [
        BoxShadow(
          color: Color(0x26000000),
          blurRadius: 10,
          offset: Offset(0, 3),
        ),
      ],
    ),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 16, color: AppColors.coral),
        const SizedBox(width: 5),
        Text(
          text,
          style: const TextStyle(
            fontSize: 12.5,
            fontWeight: FontWeight.w800,
            color: AppColors.navy,
          ),
        ),
      ],
    ),
  );

  /// Dotted connector between two progress nodes.
  Widget _dots(Color c) => Expanded(
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 4),
      child: LayoutBuilder(
        builder: (_, cs) {
          final n = (cs.maxWidth / 7).floor().clamp(2, 40);
          return Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              for (var i = 0; i < n; i++)
                Container(
                  width: 3,
                  height: 3,
                  decoration: BoxDecoration(color: c, shape: BoxShape.circle),
                ),
            ],
          );
        },
      ),
    ),
  );

  Widget _node(int i, int filled, bool done, Color color) {
    final completedCount = done ? 5 : (filled - 1).clamp(0, 5);
    final isCurrent = !done && filled > 0 && i == filled - 1;
    if (isCurrent) {
      return Container(
        width: 30,
        height: 30,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: AppColors.white,
          border: Border.all(color: color, width: 2),
        ),
        child: Icon(Icons.delivery_dining, size: 16, color: color),
      );
    }
    final completed = i < completedCount;
    return Container(
      width: 22,
      height: 22,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: completed ? color : AppColors.white,
        border: completed ? null : Border.all(color: AppColors.cardBorder),
      ),
      child: Icon(
        Icons.check,
        size: 13,
        color: completed ? Colors.white : AppColors.subtle,
      ),
    );
  }

  Widget _progressDots(int filled, bool done, Color color, int? mins) {
    final showEta = !done && filled == 4 && mins != null && mins > 0;
    return Column(
      children: [
        if (showEta)
          Align(
            alignment: Alignment(-1 + 2 * (filled - 1) / 4, 0),
            child: Padding(
              padding: const EdgeInsets.only(bottom: 4),
              child: Text(
                '$mins min away',
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: AppColors.navy,
                ),
              ),
            ),
          ),
        Row(
          children: [
            for (var i = 0; i < 5; i++) ...[
              _node(i, filled, done, color),
              if (i < 4)
                _dots(
                  i < (done ? 5 : filled - 1) ? color : AppColors.cardBorder,
                ),
            ],
          ],
        ),
      ],
    );
  }

  Widget _blackCallBtn(IconData icon, VoidCallback onTap) => InkWell(
    onTap: onTap,
    customBorder: const CircleBorder(),
    child: Container(
      width: 44,
      height: 44,
      decoration: const BoxDecoration(
        shape: BoxShape.circle,
        color: AppColors.navy,
      ),
      child: Icon(icon, size: 19, color: Colors.white),
    ),
  );

  Widget _backOnly(BuildContext context, Widget child) => Scaffold(
    body: Stack(
      children: [
        Center(child: child),
        Positioned(top: 0, left: 0, right: 0, child: _topBar(context)),
      ],
    ),
  );

  // ── Build ─────────────────────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<OrderBloc, OrderState>(
      listener: (context, state) {
        // API poll is backup: feed its rider point into the smooth dot.
        if (state is OrderDetailLoaded &&
            state.order.orderId == widget.orderId) {
          _lastGood = state.order;
          final order = state.order;
          if (order.riderLat != null && order.riderLng != null) {
            _glideTo(LatLng(order.riderLat!, order.riderLng!));
          }
          _maybeRefreshEta(order);
          unawaited(_refreshRoute());
        }
      },
      builder: (context, state) {
        CustomerOrderModel? order;
        if (state is OrderDetailLoaded &&
            state.order.orderId == widget.orderId) {
          order = state.order;
        } else if (_lastGood != null && _lastGood!.orderId == widget.orderId) {
          order = _lastGood;
        }
        if (order == null) {
          if (state is OrderError) {
            return _backOnly(
              context,
              Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(state.message, textAlign: TextAlign.center),
                    const SizedBox(height: 12),
                    ElevatedButton(
                      onPressed: () => context.read<OrderBloc>().add(
                        OrderDetailRequested(widget.orderId),
                      ),
                      child: const Text('Retry'),
                    ),
                  ],
                ),
              ),
            );
          }
          return _backOnly(
            context,
            const CircularProgressIndicator(color: AppColors.coral),
          );
        }
        final od = order;
        final status = _liveStatus ?? od.status;
        final rider = _riderPoint(od.riderLat, od.riderLng);
        final done = status == 'delivered';
        final cancelled = status == 'cancelled' || status == 'rejected';
        final mins = _etaMins(status, rider, od.dropLat, od.dropLng);

        final isHallOrder = od.hall != null;
        final mainStore = isHallOrder && od.storeCard != null ? od.storeCard : (od.restaurants.isNotEmpty ? od.restaurants[0] : null);
        final mainLat = mainStore?['lat'];
        final mainLng = mainStore?['lng'];
        final mainLogo = mainStore?['logo'];
        final mainName = mainStore?['name'];

        final markers = <Marker>[
          if (mainLat is num && mainLng is num && mainStore != null)
            Marker(
              point: LatLng(mainLat.toDouble(), mainLng.toDouble()),
              width: 140,
              height: 34,
              alignment: Alignment.topCenter,
              child: Container(
                padding: const EdgeInsets.fromLTRB(4, 4, 8, 4),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: AppColors.cardBorder),
                  boxShadow: const [
                    BoxShadow(
                      color: Color(0x26000000),
                      blurRadius: 6,
                      offset: Offset(0, 2),
                    ),
                  ],
                ),
                child: Row(
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(6),
                      child: Container(
                        width: 24,
                        height: 24,
                        color: AppColors.mutedBg,
                        child: AppImage(
                          image: mainLogo as String?,
                          width: 24,
                          height: 24,
                          fallbackIcon: Icons.storefront,
                          fallbackColor: AppColors.coral,
                          fallbackSize: 14,
                        ),
                      ),
                    ),
                    const SizedBox(width: 5),
                    Expanded(
                      child: Text(
                        (mainName as String?)?.isNotEmpty == true
                            ? (mainName as String)
                            : (od.storeName ?? 'Store'),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w700,
                          color: AppColors.navy,
                          height: 1.1,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          if (!isHallOrder)
            for (final entry in od.restaurants.asMap().entries.skip(1))
            if (entry.value['lat'] is num && entry.value['lng'] is num)
              Marker(
                point: LatLng(
                  (entry.value['lat'] as num).toDouble(),
                  (entry.value['lng'] as num).toDouble(),
                ),
                width: 48,
                height: 48,
                alignment: Alignment.topCenter,
                child: Container(
                  width: 36,
                  height: 36,
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: AppColors.cardBorder),
                    boxShadow: const [
                      BoxShadow(
                        color: Color(0x33000000),
                        blurRadius: 4,
                        offset: Offset(0, 1),
                      ),
                    ],
                  ),
child: Center(
                    child: Text(
                      '${entry.key + 1}',
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w800,
                        color: AppColors.navy,
                      ),
                    ),
                  ),
                ),
              ),
          if (od.dropLat != null && od.dropLng != null)
            Marker(
              point: LatLng(od.dropLat!, od.dropLng!),
              width: 48,
              height: 48,
              child: Image.asset(
                'assets/my-location.png',
                width: 44,
                height: 44,
              ),
            ),
          if (rider != null)
            Marker(
              point: rider,
              width: 48,
              height: 48,
              child: Image.asset(
                'assets/rider-location.png',
                width: 44,
                height: 44,
              ),
            ),
        ];
        final center = markers.isNotEmpty
            ? markers.last.point
            : const LatLng(12.9716, 77.5946);
        final filled = _filledSegments(status);
        final barColor = done
            ? AppColors.success
            : (cancelled ? AppColors.danger : AppColors.coral);
        final screenH = MediaQuery.of(context).size.height;
        final kmLeft = (status == 'handed_over' &&
            rider != null &&
            od.dropLat != null &&
            od.dropLng != null)
            ? _kmBetween(
          rider.latitude,
          rider.longitude,
          od.dropLat!,
          od.dropLng!,
        )
            : null;

        return Scaffold(
          body: Stack(
            children: [
              // ── Map (upper part of the screen; the sheet covers the rest) ──
              Positioned(
                top: 0,
                left: 0,
                right: 0,
                height: screenH * 0.62,
                child: FlutterMap(
                  mapController: _mapController,
                  options: MapOptions(initialCenter: center, initialZoom: 15),
                  children: [
                    TileLayer(
                      urlTemplate:
                      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                      userAgentPackageName: 'in.sopzy.customer',
                    ),
                    if (_travelled.length >= 2 || _route.length >= 2)
                      PolylineLayer(
                        polylines: [
                          if (_travelled.length >= 2)
Polyline(
                              points: _travelled,
                              strokeWidth: 5,
                              color: Colors.green,
                              borderStrokeWidth: 1.5,
                              borderColor: Colors.white,
                            ),
                            if (_route.length >= 2)
                              Polyline(
                                points: _route,
                                strokeWidth: 4,
                                color: Colors.red,
                                pattern: const StrokePattern.dotted(
                                  spacingFactor: 2,
                                ),
                              ),
                        ],
                      ),
                    MarkerLayer(markers: markers),
                  ],
                ),
              ),

              // ── Floating top bar ──
              Positioned(
                top: 0,
                left: 0,
                right: 0,
                child: _topBar(
                  context,
onFullMap: () => Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => FullMapScreen(
                          orderId: widget.orderId,
                          dropLat: od.dropLat,
                          dropLng: od.dropLng,
                          riderLat: od.riderLat,
                          riderLng: od.riderLng,
                          storeLat: isHallOrder ? (mainLat as num?)?.toDouble() : _storeLat,
                          storeLng: isHallOrder ? (mainLng as num?)?.toDouble() : _storeLng,
                          storeName: mainName as String?,
                          storeLogo: mainLogo as String?,
                          initialRoute: _route,
                        ),
                      ),
                    ),
                ),
              ),

              // ── ETA bubble on the map ──
              if (mins != null && mins > 0)
                Positioned(
                  top: MediaQuery.of(context).padding.top + 70,
                  left: 16,
                  child: _mapChip(Icons.delivery_dining, '$mins min'),
                ),

              // ── Draggable bottom sheet ──
              DraggableScrollableSheet(
                initialChildSize: 0.48,
                minChildSize: 0.3,
                maxChildSize: 0.94,
                builder: (context, scrollCtrl) => Container(
                  decoration: BoxDecoration(
                    color: Theme.of(context).scaffoldBackgroundColor,
                    borderRadius: const BorderRadius.vertical(
                      top: Radius.circular(28),
                    ),
                    boxShadow: const [
                      BoxShadow(
                        color: Color(0x26000000),
                        blurRadius: 16,
                        offset: Offset(0, -3),
                      ),
                    ],
                  ),
                  child: ListView(
                    controller: scrollCtrl,
                    padding: const EdgeInsets.fromLTRB(16, 10, 16, 28),
                    children: [
                      Center(
                        child: Container(
                          width: 40,
                          height: 4,
                          decoration: BoxDecoration(
                            color: AppColors.cardBorder,
                            borderRadius: BorderRadius.circular(2),
                          ),
                        ),
                      ),
                      const SizedBox(height: 16),

                      // Rider row: avatar, name, black call buttons
                      if (od.riderName != null) ...[
                        Row(
                          children: [
                            Container(
                              width: 48,
                              height: 48,
                              decoration: const BoxDecoration(
                                shape: BoxShape.circle,
                                color: AppColors.mutedBg,
                              ),
                              child: ClipOval(
                                child: AppImage(
                                  image: od.riderImage,
                                  width: 48,
                                  height: 48,
                                  fallbackIcon: Icons.delivery_dining,
                                  fallbackColor: AppColors.coral,
                                  fallbackSize: 24,
                                ),
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Text(
                                    'Delivery partner',
                                    style: TextStyle(
                                      fontSize: 11.5,
                                      color: AppColors.subtle,
                                    ),
                                  ),
                                  Text(
                                    od.riderName ?? 'Delivery partner',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 17,
                                      fontWeight: FontWeight.w800,
                                      color: AppColors.navy,
                                    ),
                                  ),
                                  const SizedBox(height: 2),
                                  Row(
                                    children: [
                                      const Icon(
                                        Icons.star_rounded,
                                        size: 14,
                                        color: Color(0xFFF5A623),
                                      ),
                                      const SizedBox(width: 2),
                                      if (od.riderRating != null)
                                        Text(
                                          od.riderRating!.toStringAsFixed(1),
                                          style: const TextStyle(
                                            fontSize: 12,
                                            fontWeight: FontWeight.w700,
                                            color: AppColors.navy,
                                          ),
                                        ),
                                      if (od.riderRating != null &&
                                          od.riderRatingCount > 0)
                                        Text(
                                          ' · ${od.riderRatingCount} ratings',
                                          style: const TextStyle(
                                            fontSize: 11.5,
                                            color: AppColors.subtle,
                                          ),
                                        ),
                                      if (od.riderRating == null)
                                        const Text(
                                          'New partner',
                                          style: TextStyle(
                                            fontSize: 11.5,
                                            color: AppColors.subtle,
                                          ),
                                        ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                            if ((od.riderPhone ?? '').isNotEmpty)
                              _blackCallBtn(
                                Icons.call,
                                    () => _call(od.riderPhone),
                              ),
                            if ((od.storePhone ?? '').isNotEmpty) ...[
                              const SizedBox(width: 8),
                              _blackCallBtn(
                                Icons.storefront_outlined,
                                    () => _call(od.storePhone),
                              ),
                            ],
                          ],
                        ),
                        const SizedBox(height: 12),
                      ],

                      // Status pill
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 11,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.mutedBg,
                          borderRadius: BorderRadius.circular(14),
                        ),
                        child: Row(
                          children: [
                            Container(
                              width: 8,
                              height: 8,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: barColor,
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                _title(status, mins),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.navy,
                                ),
                              ),
                            ),
                            if (kmLeft != null)
                              Text(
                                '${kmLeft.toStringAsFixed(1)} km left',
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: AppColors.subtle,
                                ),
                              ),
                          ],
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.fromLTRB(4, 6, 4, 0),
                        child: Text(
                          _subtitle(status),
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.subtle,
                          ),
                        ),
                      ),
                      const SizedBox(height: 14),

                      // Booking-style order card
                      _card(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                    CrossAxisAlignment.start,
                                    children: [
                                      const Text(
                                        'Order',
                                        style: TextStyle(
                                          fontSize: 12,
                                          color: AppColors.subtle,
                                        ),
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        od.orderId,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontSize: 16,
                                          fontWeight: FontWeight.w800,
                                          color: AppColors.navy,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 12,
                                    vertical: 6,
                                  ),
                                  decoration: BoxDecoration(
                                    color: done
                                        ? AppColors.success
                                        : (cancelled
                                        ? AppColors.danger
                                        : AppColors.navy),
                                    borderRadius: BorderRadius.circular(20),
                                  ),
                                  child: Text(
                                    _badge(status),
                                    style: const TextStyle(
                                      color: Colors.white,
                                      fontSize: 11.5,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 16),
                            _progressDots(filled, done, barColor, mins),
                            const SizedBox(height: 16),
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Expanded(
                                  child: _kv('From', od.storeName ?? 'Store'),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: _kv('To', od.address ?? '—'),
                                ),
                              ],
                            ),
                            const SizedBox(height: 12),
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Expanded(
                                  child: _kv(
                                    'Order cost',
                                    '₹${(od.payableTotal > 0 ? od.payableTotal : od.orderTotal).toStringAsFixed(2)}',
                                  ),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: _kv(
                                    'Payment',
                                    od.paymentMethod.isEmpty
                                        ? '—'
                                        : od.paymentMethod.toUpperCase(),
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 12),

                      // Order status timeline
                      _card(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            _sectionTitle('Order status'),
                            const SizedBox(height: 8),
                            OrderTimeline(status: status),
                          ],
                        ),
                      ),
                      const SizedBox(height: 12),

                      // Order summary
                      _card(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            if (od.storeName != null) ...[
                              Row(
                                children: [
                                  ClipRRect(
                                    borderRadius: BorderRadius.circular(8),
                                    child: AppImage(
                                      image: od.storeLogo,
                                      width: 44,
                                      height: 44,
                                    ),
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                      CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          od.storeName ?? 'Store',
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                            fontSize: 15,
                                            fontWeight: FontWeight.w700,
                                            color: AppColors.navy,
                                          ),
                                        ),
                                        if ((od.storeAddress ?? '').isNotEmpty)
                                          Text(
                                            od.storeAddress!,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(
                                              fontSize: 12,
                                              color: AppColors.subtle,
                                            ),
                                          ),
                                      ],
                                    ),
                                  ),
                                  if ((od.storePhone ?? '').isNotEmpty)
                                    _callButton(() => _call(od.storePhone)),
                                ],
                              ),
                              const Divider(height: 24),
                            ],
                            _sectionTitle('Order summary'),
                            const SizedBox(height: 8),
                            ..._itemGroups(od, context),
                            const Divider(height: 24),
                            _sectionTitle('Bill details'),
                            const SizedBox(height: 6),
                            _billRow(
                              od.gstInclusive
                                  ? 'Item total (incl. GST)'
                                  : 'Item total',
                              od.subtotal,
                            ),
                            if (od.deliveryFee > 0)
                              _billRow('Delivery fee', od.deliveryFee),
                            if (od.deliveryGst > 0)
                              _billRow(
                                'GST on delivery (${od.deliveryGstPercent.toStringAsFixed(2)}%)',
                                od.deliveryGst,
                              ),
                            if (od.gstAmount > 0) ...[
                              _billRow(
                                od.gstInclusive ? 'Incl. CGST' : 'CGST',
                                od.cgstAmount > 0
                                    ? od.cgstAmount
                                    : od.gstAmount / 2,
                              ),
                              _billRow(
                                od.gstInclusive ? 'Incl. SGST' : 'SGST',
                                od.sgstAmount > 0
                                    ? od.sgstAmount
                                    : od.gstAmount -
                                    (od.cgstAmount > 0
                                        ? od.cgstAmount
                                        : od.gstAmount / 2),
                              ),
                            ] else if (od.gstExempt)
                              const Padding(
                                padding: EdgeInsets.symmetric(vertical: 3),
                                child: Row(
                                  mainAxisAlignment:
                                  MainAxisAlignment.spaceBetween,
                                  children: [
                                    Text(
                                      'GST',
                                      style: TextStyle(
                                        fontSize: 13,
                                        color: AppColors.subtle,
                                      ),
                                    ),
                                    Text(
                                      'Exempt',
                                      style: TextStyle(
                                        fontSize: 13,
                                        fontWeight: FontWeight.w600,
                                        color: AppColors.navy,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            if (od.couponAmount + od.discountAmount > 0)
                              _billRow(
                                'Coupon${(od.couponCode ?? od.deliveryCouponCode) != null ? ' ${(od.couponCode ?? od.deliveryCouponCode)!}' : ''}',
                                -(od.couponAmount + od.discountAmount),
                                green: true,
                              ),
                            const Divider(height: 18),
                            _billRow(
                              'Order amount',
                              od.orderTotal + od.walletAmount,
                            ),
                            if (od.walletAmount > 0)
                              _billRow(
                                'Wallet',
                                -od.walletAmount,
                                green: true,
                              ),
                            if (od.pgFee > 0)
                              _billRow(
                                'Payment gateway fee (${od.pgFeePercent.toStringAsFixed(2)}%)',
                                od.pgFee,
                              ),
                            if (od.pgFeeGst > 0)
                              _billRow(
                                'GST on gateway fee (${od.pgFeeGstPercent.toStringAsFixed(2)}%)',
                                od.pgFeeGst,
                              ),
                            const Divider(height: 20),
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(
                                  od.paymentStatus == 'paid'
                                      ? 'Total paid'
                                      : 'Bill total',
                                  style: const TextStyle(
                                    fontSize: 15,
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.navy,
                                  ),
                                ),
                                Text(
                                  '₹${(od.payableTotal > 0 ? od.payableTotal : od.orderTotal).toStringAsFixed(2)}',
                                  style: const TextStyle(
                                    fontSize: 16,
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.navy,
                                  ),
                                ),
                              ],
                            ),
                            if (od.paymentMethod.isNotEmpty)
                              Padding(
                                padding: const EdgeInsets.only(top: 6),
                                child: Text(
                                  'Paid via ${od.paymentMethod.toUpperCase()}',
                                  style: const TextStyle(
                                    color: AppColors.subtle,
                                    fontSize: 12,
                                  ),
                                ),
                              ),
                            Padding(
                              padding: const EdgeInsets.only(top: 2),
                              child: Text(
                                'Order ID: ${od.orderId}',
                                style: const TextStyle(
                                  color: AppColors.subtle,
                                  fontSize: 12,
                                ),
                              ),
                            ),
                            if ((od.storeGstin ?? '').isNotEmpty)
                              Padding(
                                padding: const EdgeInsets.only(top: 2),
                                child: Text(
                                  'GSTIN: ${od.storeGstin}',
                                  style: const TextStyle(
                                    color: AppColors.subtle,
                                    fontSize: 12,
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),

                      // Delivery address
                      if (od.address != null) ...[
                        const SizedBox(height: 12),
                        _card(
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Icon(
                                Icons.home_outlined,
                                color: AppColors.coral,
                                size: 22,
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    const Text(
                                      'Delivery address',
                                      style: TextStyle(
                                        fontSize: 14,
                                        fontWeight: FontWeight.w700,
                                        color: AppColors.navy,
                                      ),
                                    ),
                                    const SizedBox(height: 3),
                                    Text(
                                      od.address!,
                                      style: const TextStyle(
                                        color: AppColors.subtle,
                                        fontSize: 13,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],

                      // Help
                      const SizedBox(height: 12),
                      _card(
                        child: Row(
                          children: [
                            const Icon(
                              Icons.support_agent,
                              color: AppColors.coral,
                              size: 24,
                            ),
                            const SizedBox(width: 12),
                            const Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'Need help with this order?',
                                    style: TextStyle(
                                      fontSize: 14,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.navy,
                                    ),
                                  ),
                                  SizedBox(height: 2),
                                  Text(
                                    'Call the store and we will sort it out',
                                    style: TextStyle(
                                      fontSize: 12,
                                      color: AppColors.subtle,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            if ((od.storePhone ?? '').isNotEmpty)
                              TextButton(
                                onPressed: () => _call(od.storePhone),
                                child: const Text(
                                  'Help',
                                  style: TextStyle(
                                    color: AppColors.coral,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  /// Items grouped by dish, each line with qty, options, price and rating.
  List<Widget> _itemGroups(CustomerOrderModel od, BuildContext context) {
    final groups = <String, List<CustomerOrderItem>>{};
    for (final ln in od.items) {
      groups.putIfAbsent(ln.itemId, () => []).add(ln);
    }
    return [
      for (final entry in groups.entries)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 4),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                entry.value.first.itemName,
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: AppColors.navy,
                ),
              ),
              const SizedBox(height: 2),
              for (final i in entry.value)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 3),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 6,
                          vertical: 3,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.mutedBg,
                          borderRadius: BorderRadius.circular(4),
                        ),
                        child: Text(
                          '${i.quantity} X',
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: AppColors.subtle,
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child:
                        ((i.variant ?? '').isNotEmpty || i.addons.isNotEmpty)
                            ? Text(
                          [
                            if ((i.variant ?? '').isNotEmpty) i.variant!,
                            ...i.addons,
                          ].join(' · '),
                          style: const TextStyle(
                            color: AppColors.subtle,
                            fontSize: 12,
                          ),
                        )
                            : const SizedBox.shrink(),
                      ),
                      Text(
                        '₹${i.rowTotal.toStringAsFixed(2)}',
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w600,
                          color: AppColors.navy,
                        ),
                      ),
                    ],
                  ),
                ),
              if (od.status == 'delivered' &&
                  entry.value.any((ln) => !ln.rated))
                _ItemStars(
                  orderId: od.orderId,
                  itemId: entry.key,
                  onRated: () => context.read<OrderBloc>().add(
                    OrderDetailRequested(od.orderId),
                  ),
                ),
              if (od.status == 'delivered' &&
                  entry.value.every((ln) => ln.rated))
                _ratedStars(entry.value),
            ],
          ),
        ),
    ];
  }
}

// ── Shared widgets ───────────────────────────────────────────────────────

Widget _ratedStars(List<CustomerOrderItem> lines) {
  final given = lines
      .map((ln) => ln.ratingStars)
      .whereType<int>()
      .fold<int?>(null, (a, b) => b);
  if (given == null) {
    return const Padding(
      padding: EdgeInsets.only(top: 2),
      child: Text(
        'Rated ✓',
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w700,
          color: AppColors.success,
        ),
      ),
    );
  }
  return Padding(
    padding: const EdgeInsets.only(top: 2),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (var i = 1; i <= 5; i++)
          Padding(
            padding: const EdgeInsets.only(right: 2),
            child: Icon(
              i <= given ? Icons.star : Icons.star_border,
              size: 18,
              color: AppColors.coral,
            ),
          ),
      ],
    ),
  );
}

/// Small label + value pair (From / To / Order cost ...).
Widget _kv(String label, String value) => Column(
  crossAxisAlignment: CrossAxisAlignment.start,
  children: [
    Text(label, style: const TextStyle(fontSize: 12, color: AppColors.subtle)),
    const SizedBox(height: 2),
    Text(
      value,
      maxLines: 2,
      overflow: TextOverflow.ellipsis,
      style: const TextStyle(
        fontSize: 14.5,
        fontWeight: FontWeight.w700,
        color: AppColors.navy,
      ),
    ),
  ],
);

Widget _card({required Widget child}) => Container(
  width: double.infinity,
  padding: const EdgeInsets.all(16),
  decoration: BoxDecoration(
    color: AppColors.white,
    borderRadius: BorderRadius.circular(20),
    boxShadow: const [
      BoxShadow(color: Color(0x14000000), blurRadius: 12, offset: Offset(0, 4)),
    ],
  ),
  child: child,
);

Widget _sectionTitle(String text) => Text(
  text,
  style: const TextStyle(
    fontSize: 14,
    fontWeight: FontWeight.w800,
    color: AppColors.navy,
  ),
);

Widget _callButton(VoidCallback onTap) => InkWell(
  onTap: onTap,
  customBorder: const CircleBorder(),
  child: Container(
    width: 40,
    height: 40,
    decoration: BoxDecoration(
      shape: BoxShape.circle,
      color: AppColors.coral.withValues(alpha: 0.12),
    ),
    child: const Icon(Icons.call, size: 18, color: AppColors.coral),
  ),
);

Widget _billRow(String label, double amount, {bool green = false}) => Padding(
  padding: const EdgeInsets.symmetric(vertical: 3),
  child: Row(
    mainAxisAlignment: MainAxisAlignment.spaceBetween,
    children: [
      Text(
        label,
        style: const TextStyle(fontSize: 13, color: AppColors.subtle),
      ),
      Text(
        '${amount < 0 ? '−' : ''}₹${amount.abs().toStringAsFixed(2)}',
        style: TextStyle(
          fontSize: 13,
          fontWeight: FontWeight.w600,
          color: green ? AppColors.success : AppColors.navy,
        ),
      ),
    ],
  ),
);

Future<void> _call(String? phone) async {
  if (phone == null || phone.isEmpty) return;
  final uri = Uri.parse('tel:$phone');
  try {
    await launchUrl(uri);
  } catch (_) {
    // no dialer: ignore
  }
}

class _ItemStars extends StatefulWidget {
  final String orderId;
  final String itemId;
  final VoidCallback onRated;
  const _ItemStars({
    required this.orderId,
    required this.itemId,
    required this.onRated,
  });

  @override
  State<_ItemStars> createState() => _ItemStarsState();
}

class _ItemStarsState extends State<_ItemStars> {
  bool _busy = false;

  Future<void> _pick(int stars) async {
    setState(() => _busy = true);
    try {
      await sl<OrderRemoteDataSource>().rateItems(widget.orderId, [
        {'item_id': widget.itemId, 'stars': stars},
      ]);
      widget.onRated();
    } catch (_) {
      if (mounted) {
        showAppToast(context, 'Rating failed');
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 2),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (var i = 1; i <= 5; i++)
            GestureDetector(
              onTap: _busy ? null : () => _pick(i),
              child: const Padding(
                padding: EdgeInsets.only(right: 2),
                child: Icon(
                  Icons.star_border,
                  size: 18,
                  color: AppColors.subtle,
                ),
              ),
            ),
        ],
      ),
    );
  }
}