import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/app_image.dart';
import '../../data/datasources/order_datasource.dart';

class GroupTrackingScreen extends StatefulWidget {
  final String groupId;
  const GroupTrackingScreen({super.key, required this.groupId});

  @override
  State<GroupTrackingScreen> createState() => _GroupTrackingScreenState();
}

class _GroupTrackingScreenState extends State<GroupTrackingScreen> {
  Map<String, dynamic>? _data;
  List<LatLng> _route = const [];
  List<LatLng> _travelled = const [];
  List<Map<String, dynamic>> _routeStops = const [];
  double? _riderLat;
  double? _riderLng;
  double? _dropLat;
  double? _dropLng;
  double? _durationMin;
  String? _error;
  bool _loading = true;
  bool _fullMap = false;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _load();
    _timer = Timer.periodic(
      const Duration(seconds: 10),
      (_) => _load(silent: true),
    );
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _load({bool silent = false}) async {
    try {
      final ds = sl<OrderRemoteDataSource>();
      final results = await Future.wait([
        ds.groupDetail(widget.groupId),
        ds.groupRoute(widget.groupId),
      ]);
      if (!mounted) return;
      final data = results[0];
      final route = results[1];
      setState(() {
        _data = data;
        _route = _latLngList(route['points']);
        _travelled = _latLngList(route['travelled']);
        _routeStops = _list(route['restaurants']);
        _riderLat = (route['rider_lat'] as num?)?.toDouble();
        _riderLng = (route['rider_lng'] as num?)?.toDouble();
        _dropLat = (route['drop_lat'] as num?)?.toDouble();
        _dropLng = (route['drop_lng'] as num?)?.toDouble();
        _durationMin = (route['duration_min'] as num?)?.toDouble();
        _error = null;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      if (silent && _data != null) return;
      setState(() {
        _error = 'Could not load this order. Pull to retry.';
        _loading = false;
      });
    }
  }

  Map<String, dynamic> _map(dynamic raw) =>
      raw is Map ? Map<String, dynamic>.from(raw) : <String, dynamic>{};

  List<Map<String, dynamic>> _list(dynamic raw) => raw is List
      ? raw.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList()
      : const [];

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

  String _rupees(dynamic value) {
    final v = (value as num?)?.toDouble() ?? 0;
    return '₹${v.toStringAsFixed(2)}';
  }

  String _statusTitle(String status, Map<String, dynamic>? trip) {
    final tripStatus = trip?['status']?.toString() ?? '';
    if (tripStatus == 'delivered') return 'Delivered';
    if (tripStatus == 'picked_up') return 'On the way to you';
    if (tripStatus == 'accepted') return 'Rider picking up your order';
    if (tripStatus == 'requested') return 'Finding a rider';
    switch (status) {
      case 'cancelled':
        return 'Order cancelled';
      case 'ready':
        return 'All stores are ready';
      case 'preparing':
        return 'Preparing at the stores';
      case 'confirmed':
        return 'Stores confirmed your order';
      default:
        return 'Order placed';
    }
  }

  IconData _statusIcon(String status, Map<String, dynamic>? trip) {
    final tripStatus = trip?['status']?.toString() ?? '';
    if (tripStatus == 'delivered' || status == 'delivered') {
      return Icons.check_circle;
    }
    if (tripStatus == 'picked_up') return Icons.delivery_dining;
    if (status == 'cancelled') return Icons.cancel_outlined;
    if (status == 'ready') return Icons.shopping_bag;
    return Icons.restaurant;
  }

  Color _statusColor(String status, Map<String, dynamic>? trip) {
    if (status == 'cancelled') return AppColors.danger;
    final tripStatus = trip?['status']?.toString() ?? '';
    if (tripStatus == 'delivered' || status == 'delivered') {
      return AppColors.success;
    }
    return AppColors.coral;
  }

  String _stopLabel(String status) {
    switch (status) {
      case 'picked_up':
        return 'Picked up';
      case 'ready':
        return 'Ready';
      default:
        return 'Preparing';
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading && _data == null) {
      return const Scaffold(
        backgroundColor: AppColors.scaffold,
        body: Center(child: CircularProgressIndicator(color: AppColors.coral)),
      );
    }
    if (_data == null) {
      return Scaffold(
        backgroundColor: AppColors.scaffold,
        appBar: AppBar(
          backgroundColor: AppColors.white,
          elevation: 0,
          title: const Text(
            'Track Order',
            style: TextStyle(color: AppColors.navy, fontWeight: FontWeight.w800),
          ),
          iconTheme: const IconThemeData(color: AppColors.navy),
        ),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  Icons.wifi_off,
                  size: 48,
                  color: AppColors.subtle,
                ),
                const SizedBox(height: 12),
                Text(_error ?? 'Could not load this order'),
                const SizedBox(height: 12),
                ElevatedButton(
                  onPressed: _load,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.coral,
                    foregroundColor: Colors.white,
                  ),
                  child: const Text('Retry'),
                ),
              ],
            ),
          ),
        ),
      );
    }

    final group = _map(_data!['group']);
    final tripRaw = _data!['trip'];
    final trip = tripRaw is Map ? _map(tripRaw) : null;
    final orders = _list(_data!['orders']);
    final stops = _list(trip?['stops']);
    final status = group['status']?.toString() ?? 'pending';
    final eta =
        _durationMin ?? (trip?['route_duration_min'] as num?)?.toDouble();

    return Scaffold(
      backgroundColor: AppColors.scaffold,
      body: Stack(
        children: [
          Positioned.fill(child: _mapView()),
          Positioned(top: 0, left: 0, right: 0, child: _topBar(context)),
          if (eta != null && eta > 0)
            Positioned(
              top: MediaQuery.of(context).padding.top + 66,
              left: 16,
              child: _mapChip(Icons.delivery_dining, '${eta.round()} min'),
            ),
          if (!_fullMap)
            DraggableScrollableSheet(
              initialChildSize: 0.46,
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
                  padding: const EdgeInsets.fromLTRB(16, 10, 16, 32),
                  children: [
                    Center(
                      child: Container(
                        width: 40,
                        height: 4,
                        margin: const EdgeInsets.only(bottom: 12),
                        decoration: BoxDecoration(
                          color: AppColors.cardBorder,
                          borderRadius: BorderRadius.circular(2),
                        ),
                      ),
                    ),
                    _statusCard(group, trip, status, stops),
                    if (trip != null && trip['rider'] != null) ...[
                      const SizedBox(height: 12),
                      _riderCard(_map(trip['rider'])),
                    ],
                    const SizedBox(height: 12),
                    _stopsCard(stops, orders, trip),
                    const SizedBox(height: 12),
                    _billCard(group),
                    if ((group['drop_address']?.toString() ?? '')
                        .isNotEmpty) ...[
                      const SizedBox(height: 12),
                      _addressCard(group),
                    ],
                    const SizedBox(height: 18),
                    Center(
                      child: Text(
                        'Order ${group['group_id'] ?? widget.groupId}',
                        style: const TextStyle(
                          fontSize: 11,
                          color: AppColors.subtle,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          if (_fullMap)
            Positioned(
              left: 0,
              right: 0,
              bottom: 24,
              child: Center(
                child: GestureDetector(
                  onTap: () => setState(() => _fullMap = false),
                  child: _mapChip(Icons.keyboard_arrow_up, 'Show details'),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _mapView() {
    final stopEntries = <({LatLng point, Map<String, dynamic> data})>[];
    for (final s in _routeStops) {
      final lat = (s['lat'] as num?)?.toDouble();
      final lng = (s['lng'] as num?)?.toDouble();
      if (lat != null && lng != null) {
        stopEntries.add((point: LatLng(lat, lng), data: s));
      }
    }
    final drop = _dropLat != null && _dropLng != null
        ? LatLng(_dropLat!, _dropLng!)
        : null;
    final rider = _riderLat != null && _riderLng != null
        ? LatLng(_riderLat!, _riderLng!)
        : null;
    final all = <LatLng>[
      for (final e in stopEntries) e.point,
      ..._route,
      ..._travelled,
      ?drop,
      ?rider,
    ];
    final center = all.isEmpty
        ? const LatLng(11.94, 79.83)
        : LatLng(
            all.map((p) => p.latitude).reduce((a, b) => a + b) / all.length,
            all.map((p) => p.longitude).reduce((a, b) => a + b) / all.length,
          );
    final routeLine = _route.isNotEmpty
        ? _route
        : stopEntries.map((e) => e.point).toList();
    return FlutterMap(
      options: MapOptions(initialCenter: center, initialZoom: 14),
      children: [
        TileLayer(
          urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
          userAgentPackageName: 'in.sopzy.customer',
        ),
        if (_travelled.length >= 2)
          PolylineLayer(
            polylines: [
              Polyline(
                points: _travelled,
                strokeWidth: 5,
                color: Colors.green,
                borderStrokeWidth: 1.5,
                borderColor: Colors.white,
              ),
            ],
          ),
        if (routeLine.length >= 2)
          PolylineLayer(
            polylines: [
              Polyline(
                points: routeLine,
                strokeWidth: 4,
                color: Colors.red,
                pattern: const StrokePattern.dotted(spacingFactor: 2),
              ),
            ],
          ),
        MarkerLayer(
          markers: [
            for (final entry in stopEntries)
              Marker(
                point: entry.point,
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
                            image: entry.data['logo'] as String?,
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
                          (entry.data['name'] as String?)?.isNotEmpty == true
                              ? entry.data['name'] as String
                              : 'Store',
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
            if (drop != null)
              Marker(
                point: drop,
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
          ],
        ),
      ],
    );
  }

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

  Widget _topBar(BuildContext context) {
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
            _roundBtn(
              _fullMap ? Icons.fullscreen_exit : Icons.fullscreen,
              () => setState(() => _fullMap = !_fullMap),
            ),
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

  Widget _card({required Widget child}) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(
      color: AppColors.white,
      borderRadius: BorderRadius.circular(16),
      border: Border.all(color: AppColors.cardBorder),
    ),
    child: child,
  );

  Widget _statusCard(
    Map<String, dynamic> group,
    Map<String, dynamic>? trip,
    String status,
    List<Map<String, dynamic>> stops,
  ) {
    final color = _statusColor(status, trip);
    final ready = stops.where((s) => s['status'] != 'pending').length;
    final subtitle = status == 'cancelled'
        ? 'Any amount paid is refunded to your Sopzy wallet.'
        : stops.isEmpty
        ? 'We will keep this page updated automatically.'
        : '$ready of ${stops.length} stores ready · ${_rupees(group['delivery_fee'])} delivery';
    return _card(
      child: Row(
        children: [
          Container(
            width: 52,
            height: 52,
            decoration: BoxDecoration(
              color: color.withValues(alpha: 0.12),
              shape: BoxShape.circle,
            ),
            child: Icon(_statusIcon(status, trip), color: color, size: 27),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _statusTitle(status, trip),
                  style: const TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w800,
                    color: AppColors.navy,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  subtitle,
                  style: const TextStyle(fontSize: 12, color: AppColors.subtle),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _riderCard(Map<String, dynamic> rider) {
    final phone = rider['phone']?.toString() ?? '';
    return _card(
      child: Row(
        children: [
          const CircleAvatar(
            backgroundColor: AppColors.mutedBg,
            child: Icon(Icons.delivery_dining, color: AppColors.coral),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  rider['name']?.toString() ?? 'Your rider',
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w800,
                    color: AppColors.navy,
                  ),
                ),
                const Text(
                  'Picking up from each store',
                  style: TextStyle(fontSize: 12, color: AppColors.subtle),
                ),
              ],
            ),
          ),
          if (phone.isNotEmpty)
            IconButton(
              onPressed: () => launchUrl(Uri.parse('tel:$phone')),
              icon: const Icon(Icons.call, color: AppColors.coral),
            ),
        ],
      ),
    );
  }

  Widget _stopsCard(
    List<Map<String, dynamic>> stops,
    List<Map<String, dynamic>> orders,
    Map<String, dynamic>? trip,
  ) {
    final byOrder = <String, Map<String, dynamic>>{
      for (final order in orders) (order['order_id']?.toString() ?? ''): order,
    };
    return _card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Pickup stops',
            style: TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w800,
              color: AppColors.navy,
            ),
          ),
          const SizedBox(height: 10),
          if (stops.isEmpty)
            Text(
              'Stores are confirming your items.',
              style: TextStyle(fontSize: 12, color: AppColors.subtle),
            )
          else
            for (var i = 0; i < stops.length; i++) ...[
              _stopRow(stops[i], i, byOrder),
              if (i != stops.length - 1) const Divider(height: 24),
            ],
        ],
      ),
    );
  }

  Widget _stopRow(
    Map<String, dynamic> stop,
    int index,
    Map<String, dynamic> byOrder,
  ) {
    final stopStatus = stop['status']?.toString() ?? 'pending';
    final done = stopStatus == 'picked_up';
    final ready = stopStatus == 'ready';
    final orderIds =
        (stop['order_ids'] as List?)?.map((e) => e.toString()).toList() ?? [];
    final childOrders = orderIds
        .map((id) => byOrder[id])
        .whereType<Map<String, dynamic>>()
        .toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Container(
              width: 26,
              height: 26,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: done || ready ? AppColors.success : AppColors.mutedBg,
                shape: BoxShape.circle,
              ),
              child: done
                  ? const Icon(Icons.check, size: 15, color: Colors.white)
                  : Text(
                      '${index + 1}',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w800,
                        color: ready ? Colors.white : AppColors.navy,
                      ),
                    ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                stop['store_name']?.toString() ?? 'Store',
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: AppColors.navy,
                ),
              ),
            ),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
              decoration: BoxDecoration(
                color: (done ? AppColors.success : AppColors.coral).withValues(
                  alpha: 0.12,
                ),
                borderRadius: BorderRadius.circular(20),
              ),
              child: Text(
                _stopLabel(stopStatus),
                style: TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w700,
                  color: done ? AppColors.success : AppColors.coral,
                ),
              ),
            ),
          ],
        ),
        if (childOrders.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(left: 36, top: 8),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (final order in childOrders) ...[
                  for (final item in _list(order['items']))
                    Padding(
                      padding: const EdgeInsets.only(bottom: 3),
                      child: Text(
                        '${item['quantity'] ?? 1} × ${item['item_name'] ?? 'Item'}',
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.subtle,
                        ),
                      ),
                    ),
                  Text(
                    '${order['status'] ?? ''} · ${_rupees(order['order_total'])}',
                    style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: AppColors.subtle,
                    ),
                  ),
                ],
              ],
            ),
          ),
      ],
    );
  }

  Widget _billCard(Map<String, dynamic> group) {
    final paid = group['payment_status']?.toString() == 'paid';
    return _card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Bill',
            style: TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w800,
              color: AppColors.navy,
            ),
          ),
          const SizedBox(height: 8),
          _row('Items', _rupees(group['subtotal'])),
          _row('Delivery', _rupees(group['delivery_fee'])),
          if (((group['delivery_gst'] as num?)?.toDouble() ?? 0) > 0)
            _row(
              'GST on delivery (${((group['delivery_gst_percent'] as num?)?.toDouble() ?? 0).toStringAsFixed(2)}%)',
              _rupees(group['delivery_gst']),
            ),
          if (((group['gst_amount'] as num?)?.toDouble() ?? 0) > 0)
            _row('GST', _rupees(group['gst_amount'])),
          if (((group['discount_amount'] as num?)?.toDouble() ?? 0) > 0)
            _row('Discount', '-${_rupees(group['discount_amount'])}'),
          if (((group['wallet_amount'] as num?)?.toDouble() ?? 0) > 0)
            _row('Wallet used', '-${_rupees(group['wallet_amount'])}'),
          if (((group['pg_fee'] as num?)?.toDouble() ?? 0) > 0)
            _row(
              'Payment gateway fee (${((group['pg_fee_percent'] as num?)?.toDouble() ?? 0).toStringAsFixed(2)}%)',
              _rupees(group['pg_fee']),
            ),
          if (((group['pg_fee_gst'] as num?)?.toDouble() ?? 0) > 0)
            _row(
              'GST on gateway fee (${((group['pg_fee_gst_percent'] as num?)?.toDouble() ?? 0).toStringAsFixed(2)}%)',
              _rupees(group['pg_fee_gst']),
            ),
          const Divider(height: 20),
          _row(
            paid ? 'Paid' : 'To pay',
            _rupees(
              ((group['payable_total'] as num?)?.toDouble() ?? 0) > 0
                  ? group['payable_total']
                  : group['order_total'],
            ),
            bold: true,
          ),
        ],
      ),
    );
  }

  Widget _row(String label, String value, {bool bold = false}) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 3),
    child: Row(
      children: [
        Expanded(
          child: Text(
            label,
            style: TextStyle(
              fontSize: bold ? 14 : 13,
              fontWeight: bold ? FontWeight.w800 : FontWeight.w500,
              color: bold ? AppColors.navy : AppColors.subtle,
            ),
          ),
        ),
        Text(
          value,
          style: TextStyle(
            fontSize: bold ? 15 : 13,
            fontWeight: bold ? FontWeight.w800 : FontWeight.w600,
            color: AppColors.navy,
          ),
        ),
      ],
    ),
  );

  Widget _addressCard(Map<String, dynamic> group) => _card(
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Icon(Icons.location_on_outlined, color: AppColors.coral),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Delivering to',
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w800,
                  color: AppColors.navy,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                group['drop_address']?.toString() ?? '',
                style: const TextStyle(fontSize: 12, color: AppColors.subtle),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}
