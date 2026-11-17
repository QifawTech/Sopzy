import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/app_image.dart';
import '../../data/datasources/order_datasource.dart';
import '../../data/models/order_models.dart';
import '../../domain/entities/entities.dart';
import '../blocs/cart/cart_bloc.dart';
import '../blocs/order/order_bloc.dart';
import 'cart_screen.dart';
import 'group_tracking_screen.dart';
import 'tracking_screen.dart';

// Colors matched to the reference screenshot.
const _kCardBorder = Color(0xFFDCDDE3);
const _kHeaderBg = Color(0xFFF3F3F8);
const _kText = Color(0xFF282C3F);
const _kSubText = Color(0xFF7E808C);
const _kChipBg = Color(0xFFF1F1F4);
const _kDivider = Color(0xFFE2E2E8);
const _kStarOff = Color(0xFFD3D3D9);
const _kGreen = Color(0xFF1BA672);
const _kRed = Color(0xFFE23744);
const _kOrange = Color(0xFFF15700);
const _kPeach = Color(0xFFFEEBDF);

String _fmtDate(String? iso) {
  if (iso == null || iso.isEmpty) return '';
  try {
    final d = DateTime.parse(iso).toLocal();
    const months = [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ];
    final h = d.hour % 12 == 0 ? 12 : d.hour % 12;
    final ap = d.hour < 12 ? 'AM' : 'PM';
    return 'Ordered: ${months[d.month - 1]} ${d.day}, $h:${d.minute.toString().padLeft(2, '0')} $ap';
  } catch (_) {
    return '';
  }
}

class OrdersScreen extends StatefulWidget {
  const OrdersScreen({super.key});

  @override
  State<OrdersScreen> createState() => _OrdersScreenState();
}

class _OrdersScreenState extends State<OrdersScreen> {
  // Last good list stays on screen during refresh or when the shared
  // OrderBloc switches to tracking/detail states. Like Swiggy. No blink.
  List<CustomerOrderModel>? _cached;
  Map<String, Map<String, dynamic>> _groups = {};
  String? _error;

  @override
  void initState() {
    super.initState();
    context.read<OrderBloc>().add(MyOrdersRequested());
    _loadGroups();
  }

  Future<void> _loadGroups() async {
    try {
      final groups = await sl<OrderRemoteDataSource>().myGroups();
      if (!mounted) return;
      setState(() {
        _groups = {
          for (final g in groups)
            if ((g['group_id']?.toString() ?? '').isNotEmpty)
              g['group_id'].toString(): g,
        };
      });
    } catch (_) {
      // Group cards fall back to summed child totals.
    }
  }

  void _retry() {
    setState(() => _error = null);
    context.read<OrderBloc>().add(MyOrdersRequested());
    _loadGroups();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('My Orders')),
      body: BlocConsumer<OrderBloc, OrderState>(
        listener: (context, state) {
          if (state is MyOrdersLoaded) {
            setState(() {
              _cached = state.orders;
              _error = null;
            });
          } else if (state is OrderError) {
            setState(() => _error = state.message);
          }
        },
        builder: (context, state) {
          final orders =
              _cached ?? (state is MyOrdersLoaded ? state.orders : null);
          if (orders != null) {
            if (orders.isEmpty) {
              return const Center(
                child: Text(
                  'No orders yet',
                  style: TextStyle(color: AppColors.subtle),
                ),
              );
            }
            final grouped = <String, List<CustomerOrderModel>>{};
            final entries = <Object>[];
            for (final o in orders) {
              final gid = o.groupId;
              if (gid == null || gid.isEmpty) {
                entries.add(o);
              } else if (grouped.containsKey(gid)) {
                grouped[gid]!.add(o);
              } else {
                grouped[gid] = [o];
                entries.add(gid);
              }
            }
            return RefreshIndicator(
              color: AppColors.coral,
              onRefresh: () async {
                context.read<OrderBloc>().add(MyOrdersRequested());
                await _loadGroups();
              },
              child: ListView.builder(
                padding: const EdgeInsets.all(14),
                itemCount: entries.length,
                itemBuilder: (context, i) {
                  final entry = entries[i];
                  if (entry is String) {
                    final groupOrders = grouped[entry]!;
                    if (groupOrders.length < 2) {
                      return _OrderCard(
                        order: groupOrders.first,
                        onRated: () =>
                            context.read<OrderBloc>().add(MyOrdersRequested()),
                      );
                    }
                    return _GroupCard(
                      groupId: entry,
                      orders: groupOrders,
                      group: _groups[entry],
                      onRated: () =>
                          context.read<OrderBloc>().add(MyOrdersRequested()),
                    );
                  }
                  return _OrderCard(
                    order: entry as CustomerOrderModel,
                    onRated: () =>
                        context.read<OrderBloc>().add(MyOrdersRequested()),
                  );
                },
              ),
            );
          }
          if (_error != null) {
            return Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(_error!, textAlign: TextAlign.center),
                  const SizedBox(height: 12),
                  ElevatedButton(onPressed: _retry, child: const Text('Retry')),
                ],
              ),
            );
          }
          // Grey placeholder rows on very first open. Like Swiggy.
          return ListView.builder(
            padding: const EdgeInsets.all(14),
            itemCount: 4,
            itemBuilder: (_, _) => Container(
              margin: const EdgeInsets.only(bottom: 14),
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: _kCardBorder),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    height: 16,
                    width: 120,
                    decoration: BoxDecoration(
                      color: AppColors.mutedBg,
                      borderRadius: BorderRadius.circular(6),
                    ),
                  ),
                  const SizedBox(height: 8),
                  Container(
                    height: 12,
                    width: double.infinity,
                    decoration: BoxDecoration(
                      color: AppColors.mutedBg,
                      borderRadius: BorderRadius.circular(6),
                    ),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

class _OrderCard extends StatefulWidget {
  final CustomerOrderModel order;
  final VoidCallback onRated;
  const _OrderCard({required this.order, required this.onRated});

  @override
  State<_OrderCard> createState() => _OrderCardState();
}

class _OrderCardState extends State<_OrderCard> {
  bool _rating = false;

  Future<void> _rate({int? food, int? delivery}) async {
    setState(() => _rating = true);
    try {
      await sl<OrderRemoteDataSource>().rateOrder(
        widget.order.orderId,
        food: food,
        delivery: delivery,
      );
      widget.onRated();
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Rating failed')));
      }
    } finally {
      if (mounted) setState(() => _rating = false);
    }
  }

  void _reorder() {
    final o = widget.order;
    for (final i in o.items) {
      context.read<CartBloc>().add(
        CartItemAdded(
          MenuItem(id: i.itemId, name: i.itemName, price: i.itemPrice),
          o.store,
          quantity: i.quantity,
        ),
      );
    }
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => CartScreen(
          store: Store(
            id: o.store,
            name: o.storeName ?? 'Store',
            storeId: o.store,
            logo: o.storeLogo,
            type: 'restaurant',
          ),
        ),
      ),
    );
  }

  void _openDetails() {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => TrackingScreen(orderId: widget.order.orderId),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final o = widget.order;
    final delivered = o.status == 'delivered';
    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: _kCardBorder),
      ),
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(16),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: _openDetails,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // ── Header: grey band with logo, name, locality, status ──
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 8,
                ),
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.centerLeft,
                    end: Alignment.centerRight,
                    colors: [_kHeaderBg, Color(0xFFFAFAFC)],
                  ),
                ),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(6),
                      child: AppImage(
                        image: o.storeLogo,
                        width: 40,
                        height: 40,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const SizedBox(height: 2),
                          Text(
                            o.storeName ?? o.orderId,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w700,
                              color: _kText,
                            ),
                          ),
                          if ((o.address ?? '').isNotEmpty)
                            Padding(
                              padding: const EdgeInsets.only(top: 1),
                              child: Text(
                                o.address!,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 13,
                                  color: _kSubText,
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 6),
                    _StatusLabel(status: o.status),
                  ],
                ),
              ),

              // ── Items ──
              Padding(
                padding: const EdgeInsets.fromLTRB(10, 10, 10, 8),
                child: Column(
                  children: [
                    for (final i in o.items)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 3),
                        child: Row(
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 6,
                                vertical: 5,
                              ),
                              decoration: BoxDecoration(
                                color: _kChipBg,
                                borderRadius: BorderRadius.circular(3),
                              ),
                              child: Text(
                                '${i.quantity} X',
                                style: const TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w600,
                                  letterSpacing: 0.6,
                                  color: _kSubText,
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                i.itemName,
                                style: const TextStyle(
                                  fontSize: 14,
                                  color: _kText,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                  ],
                ),
              ),

              // ── Ratings ──
              if (delivered) ...[
                const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 10),
                  child: Divider(height: 1, thickness: 1, color: _kDivider),
                ),
                IntrinsicHeight(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 8,
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: _Stars(
                            label: 'Food Rating',
                            value: o.foodRating,
                            busy: _rating,
                            onPick: (v) => _rate(food: v),
                          ),
                        ),
                        Container(width: 1, color: _kDivider),
                        const SizedBox(width: 10),
                        Expanded(
                          child: _Stars(
                            label: 'Delivery Rating',
                            value: o.deliveryRating,
                            busy: _rating,
                            onPick: (v) => _rate(delivery: v),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],

              // ── Action button (full width, peach) ──
              Padding(
                padding: const EdgeInsets.fromLTRB(10, 4, 10, 0),
                child: Row(
                  children: [
                    if (delivered) ...[
                      Expanded(
                        child: SizedBox(
                          height: 42,
                          child: TextButton(
                            style: TextButton.styleFrom(
                              backgroundColor: _kPeach,
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(8),
                              ),
                            ),
                            onPressed: _reorder,
                            child: const Text(
                              'Reorder',
                              style: TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w700,
                                color: _kOrange,
                              ),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                    ],
                    Expanded(
                      child: SizedBox(
                        height: 42,
                        child: OutlinedButton(
                          style: OutlinedButton.styleFrom(
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(8),
                            ),
                            side: const BorderSide(color: _kOrange),
                          ),
                          onPressed: _openDetails,
                          child: const Text(
                            'View Details',
                            style: TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w700,
                              color: _kOrange,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),

              // ── Footer ──
              Padding(
                padding: const EdgeInsets.fromLTRB(14, 10, 14, 12),
                child: Text(
                  '${_fmtDate(o.createdAt)} • Bill Total: ₹${(o.payableTotal > 0 ? o.payableTotal : o.orderTotal).toStringAsFixed(2)}',
                  style: const TextStyle(fontSize: 12.5, color: _kSubText),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _GroupCard extends StatefulWidget {
  final String groupId;
  final List<CustomerOrderModel> orders;
  final Map<String, dynamic>? group;
  final VoidCallback onRated;
  const _GroupCard({
    required this.groupId,
    required this.orders,
    this.group,
    required this.onRated,
  });

  @override
  State<_GroupCard> createState() => _GroupCardState();
}

class _GroupCardState extends State<_GroupCard> {
  bool _rating = false;

  Future<void> _rate(String orderId, {int? food, int? delivery}) async {
    setState(() => _rating = true);
    try {
      await sl<OrderRemoteDataSource>().rateOrder(
        orderId,
        food: food,
        delivery: delivery,
      );
      widget.onRated();
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Rating failed')));
      }
    } finally {
      if (mounted) setState(() => _rating = false);
    }
  }

  void _openDetails() {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => GroupTrackingScreen(groupId: widget.groupId),
      ),
    );
  }

  String get _status {
    final groupStatus = widget.group?['status']?.toString() ?? '';
    if (groupStatus.isNotEmpty) return groupStatus;
    final statuses = widget.orders.map((o) => o.status).toSet();
    if (statuses.length == 1) return statuses.first;
    if (statuses.every((s) => s == 'delivered')) return 'delivered';
    if (statuses.every((s) => s == 'cancelled' || s == 'rejected')) {
      return 'cancelled';
    }
    for (final s in ['handed_over', 'ready', 'preparing', 'confirmed']) {
      if (statuses.contains(s)) return s;
    }
    return statuses.first;
  }

  double get _total {
    final paid = (widget.group?['payable_total'] as num?)?.toDouble();
    if (paid != null && paid > 0) return paid;
    final t = (widget.group?['order_total'] as num?)?.toDouble();
    if (t != null) return t;
    return widget.orders.fold<double>(
      0,
      (sum, o) => sum + (o.payableTotal > 0 ? o.payableTotal : o.orderTotal),
    );
  }

  String? get _createdAt {
    final c = widget.group?['created_at']?.toString();
    if (c != null && c.isNotEmpty) return c;
    return widget.orders.first.createdAt;
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: _kCardBorder),
      ),
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(16),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: _openDetails,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // ── Header: overlapping store logos + one neutral title ──
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 8,
                ),
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.centerLeft,
                    end: Alignment.centerRight,
                    colors: [_kHeaderBg, Color(0xFFFAFAFC)],
                  ),
                ),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    SizedBox(
                      width: 58,
                      height: 38,
                      child: Stack(
                        clipBehavior: Clip.none,
                        children: [
                          for (var i = 0;
                              i < widget.orders.length && i < 3;
                              i++)
                            Positioned(
                              left: i * 11.0,
                              top: 0,
                              child: Container(
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  border: Border.all(
                                    color: Colors.white,
                                    width: 2,
                                  ),
                                ),
                                child: ClipOval(
                                  child: AppImage(
                                    image: widget.orders[i].storeLogo,
                                    width: 32,
                                    height: 32,
                                  ),
                                ),
                              ),
                            ),
                          Positioned(
                            right: 0,
                            bottom: 0,
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 4,
                                vertical: 1,
                              ),
                              decoration: BoxDecoration(
                                color: _kOrange,
                                borderRadius: BorderRadius.circular(8),
                                border: Border.all(
                                  color: Colors.white,
                                  width: 1.5,
                                ),
                              ),
                              child: Text(
                                '${widget.orders.length}',
                                style: const TextStyle(
                                  fontSize: 9,
                                  fontWeight: FontWeight.w800,
                                  color: Colors.white,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const SizedBox(height: 2),
                          const Text(
                            'Multi-store order',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w700,
                              color: _kText,
                            ),
                          ),
                          const SizedBox(height: 3),
                          Text(
                            '${widget.orders.length} stores · 1 delivery',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 11,
                              color: _kSubText,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 6),
                    _StatusLabel(status: _status),
                  ],
                ),
              ),

              // ── Per-store item blocks ──
              Padding(
                padding: const EdgeInsets.fromLTRB(10, 10, 10, 4),
                child: Column(
                  children: [
                    for (var i = 0; i < widget.orders.length; i++) ...[
                      _storeBlock(widget.orders[i]),
                      if (i != widget.orders.length - 1)
                        const Padding(
                          padding: EdgeInsets.symmetric(vertical: 6),
                          child: Divider(
                            height: 1,
                            thickness: 1,
                            color: _kDivider,
                          ),
                        ),
                    ],
                  ],
                ),
              ),

              // ── Action ──
              Padding(
                padding: const EdgeInsets.fromLTRB(10, 6, 10, 0),
                child: SizedBox(
                  height: 42,
                  width: double.infinity,
                  child: OutlinedButton(
                    style: OutlinedButton.styleFrom(
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(8),
                      ),
                      side: const BorderSide(color: _kOrange),
                    ),
                    onPressed: _openDetails,
                    child: const Text(
                      'View Details',
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        color: _kOrange,
                      ),
                    ),
                  ),
                ),
              ),

              // ── Footer: one bill for the whole checkout ──
              Padding(
                padding: const EdgeInsets.fromLTRB(14, 10, 14, 12),
                child: Text(
                  '${_fmtDate(_createdAt)} • Bill Total: ₹${_total.toStringAsFixed(2)}',
                  style: const TextStyle(fontSize: 12.5, color: _kSubText),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _storeBlock(CustomerOrderModel o) {
    final delivered = o.status == 'delivered';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(5),
              child: AppImage(image: o.storeLogo, width: 22, height: 22),
            ),
            const SizedBox(width: 6),
            Expanded(
              child: Text(
                o.storeName ?? o.orderId,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w700,
                  color: _kText,
                ),
              ),
            ),
            Text(
              '₹${(o.payableTotal > 0 ? o.payableTotal : o.orderTotal).toStringAsFixed(2)}',
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: _kSubText,
              ),
            ),
          ],
        ),
        Padding(
          padding: const EdgeInsets.only(top: 4, left: 28),
          child: Column(
            children: [
              for (final i in o.items)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 2),
                  child: Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 6,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: _kChipBg,
                          borderRadius: BorderRadius.circular(3),
                        ),
                        child: Text(
                          '${i.quantity} X',
                          style: const TextStyle(
                            fontSize: 10.5,
                            fontWeight: FontWeight.w600,
                            letterSpacing: 0.6,
                            color: _kSubText,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          i.itemName,
                          style: const TextStyle(fontSize: 13, color: _kText),
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
        if (delivered)
          Padding(
            padding: const EdgeInsets.only(top: 5, left: 28),
            child: IntrinsicHeight(
              child: Row(
                children: [
                  Expanded(
                    child: _Stars(
                      label: 'Food Rating',
                      value: o.foodRating,
                      busy: _rating,
                      onPick: (v) => _rate(o.orderId, food: v),
                    ),
                  ),
                  Container(width: 1, color: _kDivider),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _Stars(
                      label: 'Delivery Rating',
                      value: o.deliveryRating,
                      busy: _rating,
                      onPick: (v) => _rate(o.orderId, delivery: v),
                    ),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

/// "Delivered ✓" style status: coloured text + filled circle icon, no pill.
class _StatusLabel extends StatelessWidget {
  final String status;
  const _StatusLabel({required this.status});

  @override
  Widget build(BuildContext context) {
    final done = status == 'delivered';
    final bad = status == 'cancelled' || status == 'rejected';
    final color = done ? _kGreen : (bad ? _kRed : _kOrange);
    final label = done
        ? 'Delivered'
        : status.replaceAll('_', ' ').toUpperCase();
    final icon = done
        ? Icons.check_circle
        : (bad ? Icons.cancel : Icons.access_time_filled);
    return Padding(
      padding: const EdgeInsets.only(top: 2),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            label,
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w600,
              color: color,
            ),
          ),
          const SizedBox(width: 4),
          Icon(icon, size: 17, color: color),
        ],
      ),
    );
  }
}

class _Stars extends StatelessWidget {
  final String label;
  final int? value;
  final bool busy;
  final ValueChanged<int> onPick;
  const _Stars({
    required this.label,
    required this.value,
    required this.busy,
    required this.onPick,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.only(left: 2),
          child: Text(
            label,
            style: const TextStyle(fontSize: 13, color: _kText),
          ),
        ),
        const SizedBox(height: 4),
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (var i = 1; i <= 5; i++)
              GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: (value == null && !busy) ? () => onPick(i) : null,
                child: Padding(
                  padding: const EdgeInsets.all(2),
                  child: Icon(
                    Icons.star_rounded,
                    size: 22,
                    color: (value ?? 0) >= i ? AppColors.coral : _kStarOff,
                  ),
                ),
              ),
          ],
        ),
      ],
    );
  }
}
