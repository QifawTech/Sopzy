import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:web_socket_channel/web_socket_channel.dart';
import '../../core/config/app_config.dart';
import '../../core/di/api_client.dart';
import '../../core/theme/app_theme.dart';
import '../../data/datasources/datasource.dart';
import '../../data/models/delivery_order.dart';
import '../../data/models/models.dart';
import '../../injection.dart';
import '../../push_service.dart';
import '../blocs/delivery_bloc.dart';
import 'account_screen.dart';
import 'delivery_detail_screen.dart';
import 'trips_screen.dart';

String _wsBase() {
  var base = AppConfig.apiBaseUrl;
  if (base.endsWith('/api/v1')) base = base.substring(0, base.length - 7);
  if (base.startsWith('https://')) return 'wss://${base.substring(8)}';
  if (base.startsWith('http://')) return 'ws://${base.substring(7)}';
  return base;
}

ImageProvider? _avatarImage(String? raw) {
  if (raw == null || raw.isEmpty) return null;
  try {
    if (raw.startsWith('data:image')) {
      return MemoryImage(base64Decode(raw.split(',').last));
    }
    return NetworkImage(raw);
  } catch (_) {
    return null;
  }
}

Color _statusColor(String status) {
  switch (status) {
    case 'ready':
      return Colors.green;
    case 'handed_over':
      return Colors.blue;
    case 'preparing':
      return Colors.purple;
    case 'delivered':
      return Colors.grey;
    default:
      return Colors.orange;
  }
}

class ActiveScreen extends StatefulWidget {
  final DeliveryPartnerModel profile;
  const ActiveScreen({super.key, required this.profile});

  @override
  State<ActiveScreen> createState() => _ActiveScreenState();
}

class _ActiveScreenState extends State<ActiveScreen> {
  int _tabIndex = 0;
  WebSocketChannel? _feed;
  StreamSubscription? _feedSub;

  @override
  void initState() {
    super.initState();
    PushService.ensurePermission();
    PushService.ensureLocation();
    context.read<DeliveryBloc>().add(DeliveriesLoadRequested());
    _connectFeed();
  }

  /// Instant wire like POS. Any news = quiet list refresh, no blink.
  /// 10s timer in bloc stays as backup if wire drops.
  void _connectFeed() {
    try {
      final token = sl<ApiClient>().token;
      if (token == null || token.isEmpty) return;
      _feed = WebSocketChannel.connect(
        Uri.parse('$_wsBase()/ws/delivery/feed?token=$token'),
      );
      _feedSub = _feed!.stream.listen(
        (_) {
          if (mounted) context.read<DeliveryBloc>().add(DeliveriesLoadRequested());
        },
        onDone: () {},
        onError: (_) {},
      );
    } catch (_) {}
  }

  @override
  void dispose() {
    _feedSub?.cancel();
    _feed?.sink.close();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IndexedStack(
        index: _tabIndex,
        children: [
          _HomeTab(profile: widget.profile),
          const TripsScreen(),
          const AccountScreen(),
        ],
      ),
      bottomNavigationBar: BottomNavigationBar(
        currentIndex: _tabIndex,
        selectedItemColor: AppColors.coral,
        unselectedItemColor: AppColors.subtle,
        onTap: (i) => setState(() => _tabIndex = i),
        items: const [
          BottomNavigationBarItem(icon: Icon(Icons.home_outlined), activeIcon: Icon(Icons.home), label: 'Home'),
          BottomNavigationBarItem(icon: Icon(Icons.receipt_long_outlined), activeIcon: Icon(Icons.receipt_long), label: 'Trips'),
          BottomNavigationBarItem(icon: Icon(Icons.person_outline), activeIcon: Icon(Icons.person), label: 'Account'),
        ],
      ),
    );
  }
}

class _HomeTab extends StatefulWidget {
  final DeliveryPartnerModel profile;
  const _HomeTab({required this.profile});

  @override
  State<_HomeTab> createState() => _HomeTabState();
}

class _HomeTabState extends State<_HomeTab> {
  DeliveryPartnerModel get profile => widget.profile;

  @override
  void initState() {
    super.initState();
    // Server is truth: show ON if backend still has rider Available
    // (e.g. app restarted while shift running).
    sl<DeliveryAuthDataSource>().getProfile().then((p) {
      if (mounted) context.read<DeliveryBloc>().add(AvailabilitySynced(p.isAvailable));
    }).catchError((_) {});
  }

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<DeliveryBloc, DeliveryState>(
      listener: (context, state) {
        if (state is DeliveryLoaded && state.notice != null && state.notice != 'Delivered') {
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(state.notice!)));
        }
        if (state is DeliveryError) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(state.message), backgroundColor: AppColors.danger),
          );
        }
      },
      builder: (context, state) {
        final orders = state is DeliveryLoaded ? state.orders : <DeliveryOrderModel>[];
        final available = state is DeliveryLoaded ? state.isAvailable : false;
        final busy = state is DeliveryLoaded ? state.busy : false;
        final active = orders.where((o) => o.status != 'delivered' && o.status != 'cancelled' && o.status != 'rejected').toList();
        final done = orders.where((o) => o.status == 'delivered').toList();
        final requests = active.where((o) => o.needsDecision).toList();
        final trips = active.where((o) => !o.needsDecision).toList();
        final earned = done.fold(0.0, (s, o) => s + o.payout);
        final avatar = _avatarImage(profile.profileImage);

        return SafeArea(
          child: RefreshIndicator(
            color: AppColors.coral,
            onRefresh: () async => context.read<DeliveryBloc>().add(DeliveriesLoadRequested()),
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Row(
                  children: [
                    ClipOval(
                      child: Container(
                        width: 56,
                        height: 56,
                        color: AppColors.mutedBg,
                        child: avatar == null
                            ? const Icon(Icons.person, size: 32, color: AppColors.coral)
                            : Image(image: avatar, fit: BoxFit.fitHeight, alignment: Alignment.center),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(profile.name, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AppColors.navy)),
                          if ((profile.vehicleName ?? profile.vehicleType ?? '').isNotEmpty)
                            Text(profile.vehicleName ?? profile.vehicleType ?? '',
                                style: const TextStyle(fontSize: 12, color: AppColors.subtle)),
                        ],
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                      decoration: BoxDecoration(
                        color: (available ? AppColors.success : AppColors.subtle).withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(
                            width: 8,
                            height: 8,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: available ? AppColors.success : AppColors.subtle,
                            ),
                          ),
                          const SizedBox(width: 6),
                          Text(available ? 'ONLINE' : 'OFFLINE',
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w800,
                                color: available ? AppColors.success : AppColors.subtle,
                              )),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: _StatCard(
                        icon: Icons.delivery_dining,
                        value: '${done.length}',
                        label: 'Trips',
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: _StatCard(
                        icon: Icons.currency_rupee,
                        value: 'Rs.${earned.toStringAsFixed(0)}',
                        label: 'Earned',
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                GestureDetector(
                  onTap: busy ? null : () => context.read<DeliveryBloc>().add(AvailabilityToggled(!available)),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                    decoration: BoxDecoration(
                      color: available ? AppColors.success : AppColors.navy,
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Row(
                      children: [
                        Icon(available ? Icons.toggle_on : Icons.toggle_off,
                            color: Colors.white, size: 32),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(available ? 'You are online' : 'Go online',
                                  style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w700)),
                              Text(available ? 'Sharing live location' : 'Tap to receive orders',
                                  style: const TextStyle(color: Colors.white70, fontSize: 12)),
                            ],
                          ),
                        ),
                        if (busy)
                          const SizedBox(
                            width: 20,
                            height: 20,
                            child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2),
                          ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                for (final o in requests) _RequestCard(order: o),
                if (trips.isNotEmpty) ...[
                  const Text('My trip', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: AppColors.navy)),
                  const SizedBox(height: 8),
                  for (final o in trips) _TripCard(order: o),
                ] else if (requests.isEmpty && state is DeliveryLoaded) ...[
                  const Card(
                    child: Padding(
                      padding: EdgeInsets.all(20),
                      child: Center(child: Text('No deliveries yet. Stay available!', style: TextStyle(color: AppColors.subtle))),
                    ),
                  ),
                ] else if (state is! DeliveryLoaded) ...[
                  for (var i = 0; i < 3; i++)
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Container(height: 16, width: 140, decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(6))),
                            const SizedBox(height: 8),
                            Container(height: 12, width: double.infinity, decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(6))),
                          ],
                        ),
                      ),
                    ),
                ],
              ],
            ),
          ),
        );
      },
    );
  }
}

class _StatCard extends StatelessWidget {
  final IconData icon;
  final String value;
  final String label;
  const _StatCard({required this.icon, required this.value, required this.label});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: AppColors.coral.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(icon, color: AppColors.coral, size: 20),
          ),
          const SizedBox(width: 10),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(value, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: AppColors.navy)),
              Text(label, style: const TextStyle(fontSize: 11, color: AppColors.subtle)),
            ],
          ),
        ],
      ),
    );
  }
}

class _TripCard extends StatelessWidget {
  final DeliveryOrderModel order;
  const _TripCard({required this.order});

  @override
  Widget build(BuildContext context) {
    final o = order;
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        title: Text(o.orderId, style: const TextStyle(fontWeight: FontWeight.w600)),
        subtitle: Text(
          '${o.itemCount} items · Rs.${o.orderTotal.toStringAsFixed(0)} · Payout Rs.${o.payout.toStringAsFixed(0)}\n${o.address ?? 'Address on details'}',
          maxLines: 3,
          overflow: TextOverflow.ellipsis,
        ),
        trailing: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
          decoration: BoxDecoration(
            color: _statusColor(o.status).withValues(alpha: 0.12),
            borderRadius: BorderRadius.circular(20),
          ),
          child: Text(o.status.replaceAll('_', ' ').toUpperCase(),
              style: TextStyle(color: _statusColor(o.status), fontSize: 11, fontWeight: FontWeight.bold)),
        ),
        onTap: () {
          Navigator.of(context).push(
            MaterialPageRoute(builder: (_) => DeliveryDetailScreen(orderId: o.orderId)),
          );
        },
      ),
    );
  }
}

/// New order request: Accept / Reject with 60s countdown.
/// Like Swiggy. Shows kitchen time so rider decides smart.
class _RequestCard extends StatefulWidget {
  final DeliveryOrderModel order;
  const _RequestCard({required this.order});

  @override
  State<_RequestCard> createState() => _RequestCardState();
}

class _RequestCardState extends State<_RequestCard> {
  Timer? _ticker;
  int _left = 60;

  @override
  void initState() {
    super.initState();
    _syncClock();
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) => _syncClock());
  }

  void _syncClock() {
    final asked = DateTime.tryParse(widget.order.deliveryRequestedAt ?? '')?.toLocal();
    if (asked == null) return;
    final left = 60 - DateTime.now().difference(asked).inSeconds;
    if (mounted) setState(() => _left = left.clamp(0, 60));
  }

  @override
  void dispose() {
    _ticker?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final o = widget.order;
    return Card(
      color: const Color(0xFFFFF7ED),
      margin: const EdgeInsets.only(bottom: 12),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: const BorderSide(color: AppColors.coral, width: 1.5),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(color: AppColors.coral, borderRadius: BorderRadius.circular(6)),
                  child: const Text('NEW ORDER', style: TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w800)),
                ),
                const Spacer(),
                Icon(Icons.timer_outlined, size: 14, color: _left <= 10 ? AppColors.danger : AppColors.subtle),
                const SizedBox(width: 4),
                Text(
                  _left > 0 ? '${_left}s' : 'passing on...',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: _left <= 10 ? AppColors.danger : AppColors.subtle,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Text(o.orderId, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.navy)),
            const SizedBox(height: 2),
            Text(
              '${o.itemCount} items · Rs.${o.orderTotal.toStringAsFixed(0)}',
              style: const TextStyle(color: AppColors.subtle, fontSize: 13),
            ),
            if (o.prepMinutes != null)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Row(
                  children: [
                    const Icon(Icons.soup_kitchen_outlined, size: 14, color: AppColors.coral),
                    const SizedBox(width: 4),
                    Text('Food ready in ~${o.prepMinutes} min',
                        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.navy)),
                  ],
                ),
              ),
            if ((o.address ?? '').isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(o.address!, maxLines: 2, overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 12, color: AppColors.subtle)),
              ),
            const SizedBox(height: 4),
            ClipRRect(
              borderRadius: BorderRadius.circular(4),
              child: LinearProgressIndicator(
                value: _left / 60,
                minHeight: 4,
                backgroundColor: AppColors.cardBorder,
                valueColor: AlwaysStoppedAnimation<Color>(_left <= 10 ? AppColors.danger : AppColors.coral),
              ),
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => context.read<DeliveryBloc>().add(DeliveryRejectRequested(o.orderId)),
                    style: OutlinedButton.styleFrom(foregroundColor: AppColors.danger),
                    child: const Text('Reject'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  flex: 2,
                  child: ElevatedButton(
                    onPressed: () => context.read<DeliveryBloc>().add(DeliveryAcceptRequested(o.orderId)),
                    style: ElevatedButton.styleFrom(backgroundColor: AppColors.success, foregroundColor: Colors.white),
                    child: const Text('Accept'),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
