import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:web_socket_channel/web_socket_channel.dart';
import '../../core/config/app_config.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../data/datasources/api_client.dart';
import '../../data/models/order_models.dart';
import '../blocs/order/order_bloc.dart';

double _kmBetween(double lat1, double lng1, double lat2, double lng2) {
  const r = 6371.0;
  final dLat = (lat2 - lat1) * math.pi / 180;
  final dLng = (lng2 - lng1) * math.pi / 180;
  final a = math.sin(dLat / 2) * math.sin(dLat / 2) +
      math.cos(lat1 * math.pi / 180) *
          math.cos(lat2 * math.pi / 180) *
          math.sin(dLng / 2) *
          math.sin(dLng / 2);
  return 2 * r * math.asin(math.sqrt(a));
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

  @override
  void initState() {
    super.initState();
    context.read<OrderBloc>().add(OrderDetailRequested(widget.orderId));
    _timer = Timer.periodic(const Duration(seconds: 10), (_) {
      if (mounted) context.read<OrderBloc>().add(OrderDetailRequested(widget.orderId));
    });
    _connectLive();
  }

  void _connectLive() {
    try {
      final token = sl<ApiClient>().token;
      if (token == null || token.isEmpty) return;
      final url = Uri.parse('$_wsBase()/ws/customer/orders/${widget.orderId}?token=$token');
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
      final left = _kmBetween(next.latitude, next.longitude, dest.latitude, dest.longitude);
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

  String _etaText(String status, LatLng? rider, double? dropLat, double? dropLng) {
    if (status != 'handed_over' || rider == null || dropLat == null || dropLng == null) {
      return _stepLabel(status);
    }
    final km = _kmBetween(rider.latitude, rider.longitude, dropLat, dropLng);
    if (km < 0.2) return 'Rider is at your door';
    final mins = (km / 25 * 60).ceil();
    return 'Arriving in about $mins min · ${_stepLabel(status)}';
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

  String _stepLabel(String status) {
    switch (status) {
      case 'pending':
        return 'Order sent to kitchen';
      case 'confirmed':
        return 'Order confirmed';
      case 'preparing':
        return 'Preparing your food';
      case 'ready':
        return 'Food is ready';
      case 'handed_over':
        return 'Rider is on the way';
      case 'delivered':
        return 'Delivered';
      default:
        return status;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.orderId)),
      body: BlocConsumer<OrderBloc, OrderState>(
        listener: (context, state) {
          // API poll is backup: feed its rider point into the smooth dot.
          if (state is OrderDetailLoaded && state.order.orderId == widget.orderId) {
            _lastGood = state.order;
            final order = state.order;
            if (order.riderLat != null && order.riderLng != null) {
              _glideTo(LatLng(order.riderLat!, order.riderLng!));
            }
          }
        },
        builder: (context, state) {
          CustomerOrderModel? order;
          if (state is OrderDetailLoaded && state.order.orderId == widget.orderId) {
            order = state.order;
          } else if (_lastGood != null && _lastGood!.orderId == widget.orderId) {
            order = _lastGood;
          }
          if (order == null) {
            if (state is OrderError) {
              return Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(state.message, textAlign: TextAlign.center),
                      const SizedBox(height: 12),
                      ElevatedButton(
                        onPressed: () => context.read<OrderBloc>().add(OrderDetailRequested(widget.orderId)),
                        child: const Text('Retry'),
                      ),
                    ],
                  ),
                ),
              );
            }
            return const Center(child: CircularProgressIndicator(color: AppColors.coral));
          }
          final status = _liveStatus ?? order.status;
          final rider = _riderPoint(order.riderLat, order.riderLng);
          final markers = <Marker>[
            if (order.dropLat != null && order.dropLng != null)
              Marker(
                point: LatLng(order.dropLat!, order.dropLng!),
                width: 48,
                height: 48,
                child: const Icon(Icons.home, size: 40, color: AppColors.navy),
              ),
            if (rider != null)
              Marker(
                point: rider,
                width: 48,
                height: 48,
                child: const Icon(Icons.delivery_dining, size: 40, color: AppColors.coral),
              ),
          ];
          final center = markers.isNotEmpty
              ? markers.last.point
              : const LatLng(12.9716, 77.5946);
          return Column(
            children: [
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(16),
                color: AppColors.mutedBg,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(_etaText(status, rider, order.dropLat, order.dropLng),
                        style: const TextStyle(fontSize: 17, fontWeight: FontWeight.bold, color: AppColors.navy)),
                    const SizedBox(height: 4),
                    Text('Rs.${order.orderTotal.toStringAsFixed(0)} · ${order.paymentStatus}',
                        style: const TextStyle(color: AppColors.subtle, fontSize: 13)),
                  ],
                ),
              ),
              Expanded(
                child: FlutterMap(
                  mapController: _mapController,
                  options: MapOptions(initialCenter: center, initialZoom: 15),
                  children: [
                    TileLayer(
                      urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                      userAgentPackageName: 'in.sopzy.customer',
                    ),
                    MarkerLayer(markers: markers),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    for (final i in order.items)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 2),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(child: Text('${i.itemName} x${i.quantity}',
                                style: const TextStyle(fontSize: 14))),
                            Text('Rs.${i.rowTotal.toStringAsFixed(0)}',
                                style: const TextStyle(fontWeight: FontWeight.w600)),
                          ],
                        ),
                      ),
                    if (order.address != null) ...[
                      const SizedBox(height: 8),
                      Text(order.address!, style: const TextStyle(color: AppColors.subtle, fontSize: 12)),
                    ],
                  ],
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}
