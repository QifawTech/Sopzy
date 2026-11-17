import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:geolocator/geolocator.dart';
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
import '../widgets/location_gate_sheet.dart';
import '../widgets/rider_pay_line.dart';
import 'account_screen.dart';
import 'delivery_detail_screen.dart';
import 'earnings_screen.dart';
import 'trip_detail_screen.dart';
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
  bool _locationGateShown = false;

  @override
  void initState() {
    super.initState();
    final deliveryBloc = context.read<DeliveryBloc>();
    if (deliveryBloc.state is DeliveryInitial ||
        deliveryBloc.state is DeliveryError) {
      deliveryBloc.add(DeliveriesLoadRequested());
    }
    PushService.ensurePermission();
    WidgetsBinding.instance.addPostFrameCallback(
      (_) => _maybeShowLocationGate(),
    );
    _connectFeed();
  }

  /// Rider entered home with GPS or permission off: explain and offer to fix.
  /// Once per app open; the Online toggle still enforces it.
  Future<void> _maybeShowLocationGate() async {
    if (_locationGateShown || !mounted) return;
    try {
      final serviceOn = await Geolocator.isLocationServiceEnabled();
      final permission = await Geolocator.checkPermission();
      final granted =
          permission == LocationPermission.whileInUse ||
          permission == LocationPermission.always;
      if (serviceOn && granted) return;
      if (!mounted) return;
      _locationGateShown = true;
      await showLocationGateSheet(context);
    } catch (_) {}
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
          if (mounted)
            context.read<DeliveryBloc>().add(DeliveriesLoadRequested());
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
      backgroundColor: AppColors.mutedBg,
      body: Stack(
        children: [
          Positioned.fill(
            child: IndexedStack(
              index: _tabIndex,
              children: [
                _HomeTab(
                  profile: widget.profile,
                  onAccountTap: () => setState(() => _tabIndex = 3),
                  onTripsTap: () => setState(() => _tabIndex = 1),
                ),
                const TripsScreen(),
                const EarningsScreen(),
                const AccountScreen(),
              ],
            ),
          ),
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: SafeArea(
              top: false,
              minimum: const EdgeInsets.fromLTRB(16, 0, 16, 12),
              child: Container(
                decoration: BoxDecoration(
                  color: AppColors.white,
                  borderRadius: BorderRadius.circular(24),
                  border: Border.all(color: AppColors.cardBorder),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.08),
                      blurRadius: 24,
                      offset: const Offset(0, 8),
                    ),
                  ],
                ),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(24),
                  child: BottomNavigationBar(
                    currentIndex: _tabIndex,
                    onTap: (i) => setState(() => _tabIndex = i),
                    type: BottomNavigationBarType.fixed,
                    backgroundColor: Colors.transparent,
                    elevation: 0,
                    selectedItemColor: AppColors.coral,
                    unselectedItemColor: AppColors.subtle,
                    selectedLabelStyle: const TextStyle(
                      fontWeight: FontWeight.w700,
                      fontSize: 12,
                    ),
                    unselectedLabelStyle: const TextStyle(
                      fontWeight: FontWeight.w600,
                      fontSize: 12,
                    ),
                    items: const [
                      BottomNavigationBarItem(
                        icon: Icon(Icons.home_outlined),
                        activeIcon: Icon(Icons.home_rounded),
                        label: 'Home',
                      ),
                      BottomNavigationBarItem(
                        icon: Icon(Icons.receipt_long_outlined),
                        activeIcon: Icon(Icons.receipt_long_rounded),
                        label: 'Trips',
                      ),
                      BottomNavigationBarItem(
                        icon: Icon(Icons.account_balance_wallet_outlined),
                        activeIcon: Icon(Icons.account_balance_wallet_rounded),
                        label: 'Earnings',
                      ),
                      BottomNavigationBarItem(
                        icon: Icon(Icons.person_outline_rounded),
                        activeIcon: Icon(Icons.person_rounded),
                        label: 'Account',
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _HomeTab extends StatefulWidget {
  final DeliveryPartnerModel profile;
  final VoidCallback onAccountTap;
  final VoidCallback onTripsTap;
  const _HomeTab({
    required this.profile,
    required this.onAccountTap,
    required this.onTripsTap,
  });

  @override
  State<_HomeTab> createState() => _HomeTabState();
}

class _HomeTabState extends State<_HomeTab> with WidgetsBindingObserver {
  DeliveryPartnerModel get profile => widget.profile;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _syncPresence();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _syncPresence();
    }
  }

  // Server is truth: re-check on open/resume so a stale Online flag
  // (killed app, GPS off) corrects itself instead of sticking.
  void _syncPresence() {
    sl<DeliveryAuthDataSource>()
        .getProfile()
        .then((p) {
          if (mounted) {
            context.read<DeliveryBloc>().add(AvailabilitySynced(p.isAvailable));
          }
        })
        .catchError((_) {});
  }

  DateTime? _parseTime(dynamic value) {
    final raw = value?.toString();
    if (raw == null || raw.isEmpty) return null;
    final parsed = DateTime.tryParse(raw);
    if (parsed == null) return null;
    // Backend sends naive IST (no zone). Zoned values still convert to local.
    final hasZone = raw.endsWith('Z') || raw.contains('+');
    return hasZone ? parsed.toLocal() : parsed;
  }

  bool _isToday(String? createdAt) {
    final time = _parseTime(createdAt);
    if (time == null) return false;
    final now = DateTime.now();
    return time.year == now.year &&
        time.month == now.month &&
        time.day == now.day;
  }

  bool _isThisWeek(String? createdAt) {
    final time = _parseTime(createdAt);
    if (time == null) return false;
    final now = DateTime.now();
    return !time.isAfter(now) && now.difference(time).inDays < 7;
  }

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<DeliveryBloc, DeliveryState>(
      listener: (context, state) {
        if (state is DeliveryLoaded &&
            state.notice != null &&
            state.notice != 'Delivered') {
          ScaffoldMessenger.of(
            context,
          ).showSnackBar(SnackBar(content: Text(state.notice!)));
        }
        if (state is DeliveryError) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(state.message),
              backgroundColor: AppColors.danger,
            ),
          );
        }
      },
      builder: (context, state) {
        final orders = state is DeliveryLoaded
            ? state.orders
            : <DeliveryOrderModel>[];
        final allTrips = state is DeliveryLoaded
            ? state.trips
            : <DeliveryTripModel>[];
        final tripRequests = allTrips.where((t) => t.needsDecision).toList();
        final activeTrips = allTrips
            .where((t) => !t.needsDecision && t.isActive)
            .toList();
        final doneTrips = allTrips
            .where((t) => t.status == 'delivered')
            .toList();
        final available = state is DeliveryLoaded ? state.isAvailable : false;
        final busy = state is DeliveryLoaded ? state.busy : false;
        final active = orders
            .where(
              (o) =>
                  o.status != 'delivered' &&
                  o.status != 'cancelled' &&
                  o.status != 'rejected',
            )
            .toList();
        final done = orders.where((o) => o.status == 'delivered').toList();
        final requests = active.where((o) => o.needsDecision).toList();
        final trips = active.where((o) => !o.needsDecision).toList();
        final todayOrders = done.where((o) => _isToday(o.createdAt)).toList();
        final todayTrips = doneTrips
            .where((t) => _isToday(t.createdAt))
            .toList();
        final todayEarned =
            todayOrders.fold(0.0, (s, o) => s + o.payout) +
            todayTrips.fold(0.0, (s, t) => s + t.payout);
        final weekOrders = done.where((o) => _isThisWeek(o.createdAt)).toList();
        final weekTrips = doneTrips
            .where((t) => _isThisWeek(t.createdAt))
            .toList();

        final weekEarned =
            weekOrders.fold(0.0, (s, o) => s + o.payout) +
            weekTrips.fold(0.0, (s, t) => s + t.payout);
        final weekCount = weekOrders.length + weekTrips.length;

        final avatar = _avatarImage(profile.profileImage);

        return SafeArea(
          child: RefreshIndicator(
            color: AppColors.coral,
            onRefresh: () async =>
                context.read<DeliveryBloc>().add(DeliveriesLoadRequested()),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 120),
              children: [
                _HomeHeader(
                  profile: profile,
                  avatar: avatar,
                  onAccountTap: widget.onAccountTap,
                ),
                const SizedBox(height: 22),
                _DeliverableHero(),
                const SizedBox(height: 18),
                _EarningsCard(
                  available: available,
                  busy: busy,
                  earned: todayEarned,
                  completed: todayOrders.length + todayTrips.length,
                  active:
                      requests.length +
                      tripRequests.length +
                      trips.length +
                      activeTrips.length,
                  loading: state is! DeliveryLoaded,
                  onToggle: () => context.read<DeliveryBloc>().add(
                    AvailabilityToggled(!available),
                  ),
                ),
                const SizedBox(height: 15),
                _RequestsGroupCard(
                  title: 'Delivery requests',
                  count: requests.length + tripRequests.length,
                  children: [
                    if (requests.isEmpty && tripRequests.isEmpty)
                      const _EmptyState(
                        title: 'No delivery requests',
                        subtitle: 'New delivery requests will appear here.',
                      )
                    else ...[
                      for (final o in requests) _RequestCard(order: o),
                      for (final t in tripRequests) _TripRequestCard(trip: t),
                    ],
                  ],
                ),
                const SizedBox(height: 15),
                if (activeTrips.isNotEmpty || trips.isNotEmpty) ...[
                  _RequestsGroupCard(
                    title: 'Active deliveries',
                    count: activeTrips.length + trips.length,
                    children: [
                      for (final t in activeTrips) _ActiveTripCard(trip: t),
                      for (final o in trips) _TripCard(order: o),
                    ],
                  ),
                  const SizedBox(height: 20),
                ],
                _TodayRidesCard(
                  onViewAll: widget.onTripsTap,
                  children: [
                    if (todayOrders.isEmpty && todayTrips.isEmpty)
                      const Padding(
                        padding: EdgeInsets.symmetric(vertical: 20),
                        child: Center(
                          child: Text(
                            'No deliveries yet today',
                            style: TextStyle(color: AppColors.subtle),
                          ),
                        ),
                      )
                    else ...[
                      for (final o in todayOrders.take(3))
                        ListTile(
                          title: Text(
                            o.orderId,
                            style: const TextStyle(
                              fontWeight: FontWeight.w600,
                              fontSize: 13,
                            ),
                          ),
                          trailing: Text(
                            '₹${o.payout.toStringAsFixed(2)}',
                            style: const TextStyle(
                              color: AppColors.success,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      for (final t in todayTrips.take(3))
                        ListTile(
                          title: Text(
                            '${t.stopCount} store pickups',
                            style: const TextStyle(fontWeight: FontWeight.w600),
                          ),
                          trailing: Text(
                            '₹${t.payout.toStringAsFixed(2)}',
                            style: const TextStyle(
                              color: AppColors.success,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                    ],
                  ],
                ),
                const SizedBox(height: 15),
                _WeekCard(earned: weekEarned, count: weekCount),
                const SizedBox(height: 20),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _HomeHeader extends StatelessWidget {
  final DeliveryPartnerModel profile;
  final ImageProvider? avatar;
  final VoidCallback onAccountTap;
  const _HomeHeader({
    required this.profile,
    required this.avatar,
    required this.onAccountTap,
  });

  @override
  Widget build(BuildContext context) {
    final initial =
        (profile.name.trim().isEmpty
                ? 'R'
                : profile.name.trim().substring(0, 1))
            .toUpperCase();
    return Row(
      children: [
        Expanded(
          child: Align(
            alignment: Alignment.centerLeft,
            child: SvgPicture.asset(
              'assets/sopzy_rider.svg',
              height: 34,
              fit: BoxFit.contain,
              semanticsLabel: 'Sopzy Rider',
            ),
          ),
        ),
        GestureDetector(
          onTap: () {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(content: Text('No new notifications')),
            );
          },
          child: Stack(
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(
                  color: AppColors.white,
                  shape: BoxShape.circle,
                  border: Border.all(color: AppColors.cardBorder),
                ),
                child: const Icon(
                  Icons.notifications_none_rounded,
                  size: 22,
                  color: AppColors.navy,
                ),
              ),
              Positioned(
                right: 9,
                top: 9,
                child: Container(
                  width: 8,
                  height: 8,
                  decoration: BoxDecoration(
                    color: AppColors.danger,
                    shape: BoxShape.circle,
                    border: Border.all(color: AppColors.white, width: 1.5),
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(width: 10),
        GestureDetector(
          onTap: onAccountTap,
          child: Container(
            width: 42,
            height: 42,
            decoration: BoxDecoration(
              color: AppColors.white,
              shape: BoxShape.circle,
              border: Border.all(color: AppColors.cardBorder),
            ),
            child: ClipOval(
              child: avatar == null
                  ? Center(
                      child: Text(
                        initial,
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          color: AppColors.navy,
                        ),
                      ),
                    )
                  : Image(
                      image: avatar!,
                      fit: BoxFit.cover,
                      errorBuilder: (context, error, stackTrace) => Center(
                        child: Text(
                          initial,
                          style: const TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                            color: AppColors.navy,
                          ),
                        ),
                      ),
                    ),
            ),
          ),
        ),
      ],
    );
  }
}

class _DeliverableHero extends StatelessWidget {
  const _DeliverableHero();

  @override
  Widget build(BuildContext context) {
    return Stack(
      clipBehavior: Clip.none,
      children: [
        Positioned(
          right: -30,
          top: -20,
          child: IgnorePointer(
            child: Image.asset(
              'assets/home_screen_top_delivery_image_.png',
              width: 250,
              fit: BoxFit.contain,
            ),
          ),
        ),
        Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Ready to',
                    style: TextStyle(
                      fontSize: 32,
                      height: 1.05,
                      fontWeight: FontWeight.w900,
                      letterSpacing: -1,
                      color: AppColors.navy,
                    ),
                  ),
                  Text.rich(
                    TextSpan(
                      children: [
                        const TextSpan(
                          text: 'deliver',
                          style: TextStyle(
                            fontSize: 34,
                            height: 1.1,
                            fontWeight: FontWeight.w900,
                            letterSpacing: -1,
                            color: AppColors.coral,
                          ),
                        ),
                        const TextSpan(
                          text: '?',
                          style: TextStyle(
                            fontSize: 34,
                            height: 1.1,
                            fontWeight: FontWeight.w900,
                            letterSpacing: -1,
                            color: AppColors.navy,
                          ),
                        ),
                      ],
                    ),
                    style: const TextStyle(
                      fontSize: 34,
                      height: 1.05,
                      fontWeight: FontWeight.w900,
                      letterSpacing: -1,
                      color: AppColors.navy,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Container(
                    width: 82,
                    height: 6,
                    decoration: BoxDecoration(
                      color: AppColors.coral,
                      borderRadius: BorderRadius.circular(4),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _EarningsCard extends StatelessWidget {
  final bool available;
  final bool busy;
  final bool loading;
  final double earned;
  final int completed;
  final int active;
  final VoidCallback onToggle;
  const _EarningsCard({
    required this.available,
    required this.busy,
    required this.loading,
    required this.earned,
    required this.completed,
    required this.active,
    required this.onToggle,
  });

  @override
  Widget build(BuildContext context) {
    final statusColor = available ? AppColors.success : AppColors.subtle;
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(15),
        border: Border.all(color: AppColors.cardBorder),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.06),
            blurRadius: 15,
            offset: const Offset(0, 12),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Text(
                "Today's earnings",
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: AppColors.subtle,
                ),
              ),
              const Spacer(),
              GestureDetector(
                onTap: busy ? null : onToggle,
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 5,
                  ),
                  decoration: BoxDecoration(
                    color: statusColor.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        available
                            ? Icons.toggle_on_rounded
                            : Icons.toggle_off_rounded,
                        size: 20,
                        color: statusColor,
                      ),
                      const SizedBox(width: 4),
                      Text(
                        available ? 'Online' : 'Offline',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w800,
                          color: statusColor,
                        ),
                      ),
                      if (busy) ...[
                        const SizedBox(width: 6),
                        SizedBox(
                          width: 10,
                          height: 10,
                          child: CircularProgressIndicator(
                            strokeWidth: 1.5,
                            color: statusColor,
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            loading ? '₹--' : '₹${earned.toStringAsFixed(2)}',
            style: const TextStyle(
              fontSize: 32,
              height: 1.1,
              fontWeight: FontWeight.w900,
              letterSpacing: -0.8,
              color: AppColors.navy,
            ),
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: _Metric(
                  label: 'Completed today',
                  value: loading ? '--' : '$completed',
                ),
              ),
              Container(
                width: 1,
                height: 32,
                margin: const EdgeInsets.symmetric(horizontal: 14),
                color: AppColors.cardBorder,
              ),
              Expanded(
                child: _Metric(
                  label: 'Active now',
                  value: loading ? '--' : '$active',
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _Metric extends StatelessWidget {
  final String label;
  final String value;
  const _Metric({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: const TextStyle(fontSize: 11, color: AppColors.subtle),
        ),
        const SizedBox(height: 2),
        Text(
          value,
          style: const TextStyle(
            fontSize: 16,
            fontWeight: FontWeight.w800,
            color: AppColors.navy,
          ),
        ),
      ],
    );
  }
}

class _TripCard extends StatelessWidget {
  final DeliveryOrderModel order;
  const _TripCard({required this.order});

  @override
  Widget build(BuildContext context) {
    final o = order;
    final statusColor = _statusColor(o.status);
    return Card(
      color: AppColors.white,
      margin: const EdgeInsets.only(bottom: 12),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: BorderSide(
          color: statusColor.withValues(alpha: 0.55),
          width: 1.5,
        ),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 3,
                  ),
                  decoration: BoxDecoration(
                    color: statusColor.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Text(
                    o.status.replaceAll('_', ' ').toUpperCase(),
                    style: TextStyle(
                      color: statusColor,
                      fontSize: 11,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              o.orderId,
              style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w700,
                color: AppColors.navy,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              o.storeName,
              style: const TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: AppColors.navy,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              '${o.itemCount} items · Rs.${o.orderTotal.toStringAsFixed(2)}',
              style: const TextStyle(color: AppColors.subtle, fontSize: 13),
            ),
            if (o.riderToStoreKm != null || o.storeToCustomerKm != null)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Wrap(
                  spacing: 10,
                  runSpacing: 2,
                  children: [
                    if (o.riderToStoreKm != null)
                      Text(
                        'You → store ${o.riderToStoreKm!.toStringAsFixed(2)} km',
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: AppColors.coral,
                        ),
                      ),
                    if (o.storeToCustomerKm != null)
                      Text(
                        'Store → customer ${o.storeToCustomerKm!.toStringAsFixed(2)} km',
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: AppColors.subtle,
                        ),
                      ),
                  ],
                ),
              ),
            const SizedBox(height: 4),
            RiderPayLine(
              pay: o.riderPay,
              fallbackFee: o.deliveryFee,
              fallbackNet: o.riderPayout,
              compact: true,
            ),
            if ((o.address ?? '').isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  o.address!,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 12, color: AppColors.subtle),
                ),
              ),
            const SizedBox(height: 10),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: () => Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => DeliveryDetailScreen(orderId: o.orderId),
                  ),
                ),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.navy,
                  foregroundColor: Colors.white,
                ),
                child: const Text('Open delivery'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _TripRequestCard extends StatefulWidget {
  final DeliveryTripModel trip;
  const _TripRequestCard({required this.trip});

  @override
  State<_TripRequestCard> createState() => _TripRequestCardState();
}

class _TripRequestCardState extends State<_TripRequestCard> {
  Timer? _ticker;
  int _left = 60;

  @override
  void initState() {
    super.initState();
    _syncClock();
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) => _syncClock());
  }

  void _syncClock() {
    final asked = DateTime.tryParse(
      widget.trip.deliveryRequestedAt ?? '',
    )?.toLocal();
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
    final t = widget.trip;
    return Card(
      color: const Color(0xFFFFF7ED),
      margin: const EdgeInsets.only(bottom: 12),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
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
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 3,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.coral,
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: const Text(
                    'MULTI-STORE TRIP',
                    style: TextStyle(
                      color: Colors.white,
                      fontSize: 11,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
                const Spacer(),
                Icon(
                  Icons.timer_outlined,
                  size: 14,
                  color: _left <= 10 ? AppColors.danger : AppColors.subtle,
                ),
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
            Text(
              '${t.stopCount} store pickups',
              style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w700,
                color: AppColors.navy,
              ),
            ),
            if (t.stops.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Column(
                  children: [
                    for (var i = 0; i < t.stops.length; i++)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 2),
                        child: Row(
                          children: [
                            Expanded(
                              child: Text(
                                '${i + 1}. ${t.stops[i].storeName}',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: AppColors.navy,
                                ),
                              ),
                            ),
                            if (t.stops[i].legDistanceKm != null)
                              Text(
                                '${t.stops[i].legDistanceKm!.toStringAsFixed(2)} km${i == 0 ? ' from you' : ''}',
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.coral,
                                ),
                              ),
                          ],
                        ),
                      ),
                    if (t.dropLegDistanceKm != null)
                      Row(
                        children: [
                          const Expanded(
                            child: Text(
                              'Customer',
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                color: AppColors.navy,
                              ),
                            ),
                          ),
                          Text(
                            '${t.dropLegDistanceKm!.toStringAsFixed(2)} km',
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: AppColors.subtle,
                            ),
                          ),
                        ],
                      ),
                  ],
                ),
              ),
            const SizedBox(height: 4),
            RiderPayLine(
              pay: t.riderPay,
              fallbackFee: t.deliveryFee,
              fallbackNet: t.riderPayout,
            ),
            if (t.routeDistanceKm != null)
              Padding(
                padding: const EdgeInsets.only(top: 2),
                child: Text(
                  'Total route ${t.routeDistanceKm!.toStringAsFixed(2)} km',
                  style: const TextStyle(
                    color: AppColors.subtle,
                    fontSize: 12,
                  ),
                ),
              ),
            if ((t.address ?? '').isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  t.address!,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 12, color: AppColors.subtle),
                ),
              ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => context.read<DeliveryBloc>().add(
                      TripRejectRequested(t.tripId),
                    ),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.danger,
                    ),
                    child: const Text('Reject'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  flex: 2,
                  child: ElevatedButton(
                    onPressed: () => context.read<DeliveryBloc>().add(
                      TripAcceptRequested(t.tripId),
                    ),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.success,
                      foregroundColor: Colors.white,
                    ),
                    child: const Text('Accept trip'),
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

class _ActiveTripCard extends StatelessWidget {
  final DeliveryTripModel trip;
  const _ActiveTripCard({required this.trip});

  @override
  Widget build(BuildContext context) {
    final t = trip;
    final statusColor = _statusColor(t.status);
    return Card(
      color: AppColors.white,
      margin: const EdgeInsets.only(bottom: 12),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: BorderSide(
          color: statusColor.withValues(alpha: 0.55),
          width: 1.5,
        ),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 3,
                  ),
                  decoration: BoxDecoration(
                    color: statusColor.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Text(
                    t.status.replaceAll('_', ' ').toUpperCase(),
                    style: TextStyle(
                      color: statusColor,
                      fontSize: 11,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
                const Spacer(),
                const Text(
                  'MULTI-STORE',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    color: AppColors.subtle,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              '${t.stopCount} store pickups',
              style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w700,
                color: AppColors.navy,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              '${t.pickedUpCount}/${t.stopCount} picked up',
              style: const TextStyle(color: AppColors.subtle, fontSize: 13),
            ),
            const SizedBox(height: 4),
            RiderPayLine(
              pay: t.riderPay,
              fallbackFee: t.deliveryFee,
              fallbackNet: t.riderPayout,
              compact: true,
            ),
            if ((t.address ?? '').isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  t.address!,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 12, color: AppColors.subtle),
                ),
              ),
            const SizedBox(height: 10),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: () => Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => TripDetailScreen(tripId: t.tripId),
                  ),
                ),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.navy,
                  foregroundColor: Colors.white,
                ),
                child: const Text('Open trip'),
              ),
            ),
          ],
        ),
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
    final asked = DateTime.tryParse(
      widget.order.deliveryRequestedAt ?? '',
    )?.toLocal();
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
        borderRadius: BorderRadius.circular(18),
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
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 3,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.coral,
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: const Text(
                    'NEW ORDER',
                    style: TextStyle(
                      color: Colors.white,
                      fontSize: 11,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
                const Spacer(),
                Icon(
                  Icons.timer_outlined,
                  size: 14,
                  color: _left <= 10 ? AppColors.danger : AppColors.subtle,
                ),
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
            Text(
              o.orderId,
              style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w700,
                color: AppColors.navy,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              o.storeName,
              style: const TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: AppColors.navy,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              '${o.itemCount} items · Rs.${o.orderTotal.toStringAsFixed(2)}',
              style: const TextStyle(color: AppColors.subtle, fontSize: 13),
            ),
            if (o.riderToStoreKm != null || o.storeToCustomerKm != null)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Wrap(
                  spacing: 10,
                  runSpacing: 2,
                  children: [
                    if (o.riderToStoreKm != null)
                      Text(
                        'You → store ${o.riderToStoreKm!.toStringAsFixed(2)} km',
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: AppColors.coral,
                        ),
                      ),
                    if (o.storeToCustomerKm != null)
                      Text(
                        'Store → customer ${o.storeToCustomerKm!.toStringAsFixed(2)} km',
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: AppColors.subtle,
                        ),
                      ),
                  ],
                ),
              ),
            const SizedBox(height: 4),
            RiderPayLine(
              pay: o.riderPay,
              fallbackFee: o.deliveryFee,
              fallbackNet: o.riderPayout,
            ),
            if (o.prepMinutes != null)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Row(
                  children: [
                    const Icon(
                      Icons.soup_kitchen_outlined,
                      size: 14,
                      color: AppColors.coral,
                    ),
                    const SizedBox(width: 4),
                    Text(
                      'Food ready in ~${o.prepMinutes} min',
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: AppColors.navy,
                      ),
                    ),
                  ],
                ),
              ),
            if ((o.address ?? '').isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  o.address!,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 12, color: AppColors.subtle),
                ),
              ),
            const SizedBox(height: 4),
            ClipRRect(
              borderRadius: BorderRadius.circular(4),
              child: LinearProgressIndicator(
                value: _left / 60,
                minHeight: 4,
                backgroundColor: AppColors.cardBorder,
                valueColor: AlwaysStoppedAnimation<Color>(
                  _left <= 10 ? AppColors.danger : AppColors.coral,
                ),
              ),
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => context.read<DeliveryBloc>().add(
                      DeliveryRejectRequested(o.orderId),
                    ),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.danger,
                    ),
                    child: const Text('Reject'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  flex: 2,
                  child: ElevatedButton(
                    onPressed: () => context.read<DeliveryBloc>().add(
                      DeliveryAcceptRequested(o.orderId),
                    ),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.success,
                      foregroundColor: Colors.white,
                    ),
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

class _WeekCard extends StatelessWidget {
  final double earned;
  final int count;
  const _WeekCard({required this.earned, required this.count});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.coral.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(15),
        border: Border.all(color: AppColors.coral.withValues(alpha: 0.3)),
      ),
      child: Row(
        children: [
          Container(
            width: 40,
            height: 40,
            decoration: const BoxDecoration(
              color: AppColors.coral,
              shape: BoxShape.circle,
            ),
            child: const Icon(
              Icons.trending_up_rounded,
              color: Colors.white,
              size: 22,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'This week',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: AppColors.subtle,
                  ),
                ),
                Text(
                  '₹${earned.toStringAsFixed(2)} earned',
                  style: const TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w900,
                    color: AppColors.navy,
                  ),
                ),
              ],
            ),
          ),
          Text(
            '$count ride${count == 1 ? '' : 's'}',
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w700,
              color: AppColors.navy,
            ),
          ),
        ],
      ),
    );
  }
}

class _TodayRidesCard extends StatelessWidget {
  final List<Widget> children;
  final VoidCallback onViewAll;
  const _TodayRidesCard({required this.children, required this.onViewAll});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(13),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(15),
        border: Border.all(color: AppColors.cardBorder),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.07),
            blurRadius: 15,
            offset: const Offset(0, 12),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Text(
                "Today's deliveries",
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: AppColors.subtle,
                ),
              ),
              const Spacer(),
              TextButton(
                onPressed: onViewAll,
                style: TextButton.styleFrom(
                  foregroundColor: AppColors.coral,
                  padding: EdgeInsets.zero,
                  minimumSize: Size.zero,
                  tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                ),
                child: const Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      'View all',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    SizedBox(width: 3),
                    Icon(Icons.chevron_right_rounded, size: 16),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          ...children,
        ],
      ),
    );
  }
}

class _RequestsGroupCard extends StatelessWidget {
  final String title;
  final int count;
  final List<Widget> children;
  const _RequestsGroupCard({
    required this.title,
    required this.count,
    required this.children,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(13),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(15),
        border: Border.all(color: AppColors.cardBorder),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.07),
            blurRadius: 15,
            offset: const Offset(0, 12),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text(
                title,
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: AppColors.subtle,
                ),
              ),
              const Spacer(),
              if (count > 0)
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 2,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.coral,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(
                    '$count',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 11,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 14),
          ...children,
        ],
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  final String title;
  final String subtitle;
  const _EmptyState({required this.title, required this.subtitle});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 18),
        child: Column(
          children: [
            const Icon(
              Icons.notifications_active_outlined,
              color: AppColors.subtle,
              size: 28,
            ),
            const SizedBox(height: 10),
            Text(
              title,
              style: const TextStyle(
                fontWeight: FontWeight.w800,
                color: AppColors.navy,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              subtitle,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 12, color: AppColors.subtle),
            ),
          ],
        ),
      ),
    );
  }
}
