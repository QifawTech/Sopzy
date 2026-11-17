import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/app_image.dart';
import '../../data/datasources/api_client.dart';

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

/// Fullscreen order map. Same pins and live route, room to explore.
class FullMapScreen extends StatefulWidget {
  final String? orderId;
  final double? dropLat;
  final double? dropLng;
  final double? riderLat;
  final double? riderLng;
  final double? storeLat;
  final double? storeLng;
  final String? storeName;
  final String? storeLogo;
  final List<LatLng> initialRoute;
  const FullMapScreen({
    super.key,
    this.orderId,
    this.dropLat,
    this.dropLng,
    this.riderLat,
    this.riderLng,
    this.storeLat,
    this.storeLng,
    this.storeName,
    this.storeLogo,
    this.initialRoute = const [],
  });

  @override
  State<FullMapScreen> createState() => _FullMapScreenState();
}

class _FullMapScreenState extends State<FullMapScreen> {
  late List<LatLng> _route = widget.initialRoute;
  List<LatLng> _travelled = const [];
  late double? _riderLat = widget.riderLat;
  late double? _riderLng = widget.riderLng;
  late double? _storeLat = widget.storeLat;
  late double? _storeLng = widget.storeLng;
  Timer? _timer;
  bool _loading = false;

  @override
  void initState() {
    super.initState();
    unawaited(_fetchRoute());
    _timer = Timer.periodic(
      const Duration(seconds: 20),
      (_) => unawaited(_fetchRoute()),
    );
  }

  Future<void> _fetchRoute() async {
    final id = widget.orderId;
    if (id == null || _loading) return;
    _loading = true;
    try {
      await sl<ApiClient>().init();
      final data = await sl<ApiClient>().get('/customer/orders/$id/route');
      final map = data as Map<String, dynamic>?;
      if (!mounted || map == null) return;
      setState(() {
        _route = _latLngList(map['points']);
        _travelled = _latLngList(map['travelled']);
        _riderLat = (map['rider_lat'] as num?)?.toDouble() ?? _riderLat;
        _riderLng = (map['rider_lng'] as num?)?.toDouble() ?? _riderLng;
        _storeLat = (map['store_lat'] as num?)?.toDouble() ?? _storeLat;
        _storeLng = (map['store_lng'] as num?)?.toDouble() ?? _storeLng;
      });
    } catch (_) {
      // Keep the last route on screen.
    } finally {
      _loading = false;
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final markers = <Marker>[
      if (_storeLat != null && _storeLng != null)
        Marker(
          point: LatLng(_storeLat!, _storeLng!),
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
                      image: widget.storeLogo,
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
                    (widget.storeName ?? '').isEmpty
                        ? 'Store'
                        : widget.storeName!,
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
      if (widget.dropLat != null && widget.dropLng != null)
        Marker(
          point: LatLng(widget.dropLat!, widget.dropLng!),
          width: 48,
          height: 48,
          child: Image.asset('assets/my-location.png', width: 44, height: 44),
        ),
      if (_riderLat != null && _riderLng != null)
        Marker(
          point: LatLng(_riderLat!, _riderLng!),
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
    return Scaffold(
      appBar: AppBar(title: const Text('Live map')),
      body: Column(
        children: [
          Expanded(
            child: FlutterMap(
              options: MapOptions(initialCenter: center, initialZoom: 15),
              children: [
                TileLayer(
                  urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                  userAgentPackageName: 'in.sopzy.customer',
                ),
                if (_travelled.length >= 2 || _route.length >= 2)
                  PolylineLayer(
                    polylines: [
                      if (_travelled.length >= 2)
                        Polyline(
                          points: _travelled,
                          strokeWidth: 5,
                          color: AppColors.coral,
                          borderStrokeWidth: 1.5,
                          borderColor: Colors.white,
                        ),
                      if (_route.length >= 2)
                        Polyline(
                          points: _route,
                          strokeWidth: 4,
                          color: const Color(0xFF8FA8C8),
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
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            color: AppColors.white,
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceEvenly,
              children: [
                if (_storeLat != null)
                  _legendIcon(
                    Icons.storefront,
                    'Store',
                  ),
                _legend('assets/my-location.png', 'You'),
                _legend('assets/rider-location.png', 'Rider'),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _legend(String asset, String label) => Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Image.asset(asset, width: 28, height: 28),
          const SizedBox(width: 6),
          Text(label, style: const TextStyle(fontSize: 13, color: AppColors.navy)),
        ],
      );

  Widget _legendIcon(IconData icon, String label) => Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 28,
            height: 28,
            decoration: const BoxDecoration(
              color: AppColors.coral,
              shape: BoxShape.circle,
            ),
            child: Icon(icon, size: 16, color: Colors.white),
          ),
          const SizedBox(width: 6),
          Text(label, style: const TextStyle(fontSize: 13, color: AppColors.navy)),
        ],
      );
}
