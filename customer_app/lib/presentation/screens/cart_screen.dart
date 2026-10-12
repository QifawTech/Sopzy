import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../data/datasources/api_client.dart';
import '../../data/datasources/order_datasource.dart';
import '../../domain/entities/entities.dart';
import '../../domain/usecases/usecases.dart';
import '../blocs/cart/cart_bloc.dart';
import '../blocs/order/order_bloc.dart';
import 'address_screen.dart';
import 'tracking_screen.dart';
import 'scratch_cards_screen.dart';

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

class _Bill {  final double subtotal;
  final double fee;
  final double gstPercent;
  final double gstAmount;
  final bool gstInclusive;
  final double total;
  const _Bill({
    required this.subtotal,
    required this.fee,
    required this.gstPercent,
    required this.gstAmount,
    required this.gstInclusive,
    required this.total,
  });
}

/// Same math as backend distance fee + GST. Shop pin to address pin.
/// Runs on every address change, same second. Like Swiggy.
/// ANY free rule: one free-delivery dish waives the customer fee.
_Bill _makeBill(double subtotal, Map<String, dynamic>? charges, Store fallback, CustomerAddress? addr, {bool freeDelivery = false}) {
  final type = ((charges?['type'] ?? fallback.type)?.toString()) ?? 'restaurant';
  final gstOn = (charges?['gst_enabled'] ?? fallback.gstEnabled) as bool? ?? false;
  final gstP = ((charges?['gst_percent'] as num?)?.toDouble()) ?? fallback.gstPercent;
  final inclusive = (charges?['gst_inclusive'] ?? fallback.gstInclusive) as bool? ?? false;
  double fee;
  if (freeDelivery) {
    fee = 0.0;
  } else if (type == 'restaurant') {
    final base = ((charges?['cust_base'] as num?)?.toDouble()) ?? fallback.custBase;
    final rate = ((charges?['cust_per_km'] as num?)?.toDouble()) ?? fallback.custPerKm;
    final free = ((charges?['cust_free_km'] as num?)?.toDouble()) ?? fallback.custFreeKm;
    final slat = ((charges?['lat'] as num?)?.toDouble()) ?? fallback.lat;
    final slng = ((charges?['lng'] as num?)?.toDouble()) ?? fallback.lng;
    if (slat == null || slng == null || addr?.lat == null || addr?.lng == null) {
      fee = base;
    } else {
      final km = _kmBetween(slat, slng, addr!.lat, addr.lng);
      final paid = km - free;
      fee = base + rate * (paid > 0 ? paid : 0);
    }
  } else {
    final feeOn = (charges?['delivery_fee_enabled'] ?? fallback.deliveryFeeEnabled) as bool? ?? false;
    final feeVal = ((charges?['delivery_fee'] ?? fallback.deliveryFee) as num?)?.toDouble() ?? 0;
    fee = feeOn ? feeVal : 0.0;
  }
  final pct = gstOn ? gstP : 0.0;
  double gstAmt;
  double total;
  if (inclusive) {
    gstAmt = subtotal - subtotal / (1 + pct / 100);
    total = subtotal + fee;
  } else {
    gstAmt = subtotal * pct / 100;
    total = subtotal + fee + gstAmt;
  }
  double r2(double v) => (v * 100).round() / 100;
  return _Bill(subtotal: r2(subtotal), fee: r2(fee), gstPercent: pct, gstAmount: r2(gstAmt), gstInclusive: inclusive, total: r2(total));
}

class CartScreen extends StatefulWidget {
  final Store store;
  const CartScreen({super.key, required this.store});

  @override
  State<CartScreen> createState() => _CartScreenState();
}

class _CartScreenState extends State<CartScreen> {
  CustomerAddress? _selected;
  bool _addrLoading = true;
  Map<String, dynamic>? _charges;
  double _walletBalance = 0;
  bool _useWallet = false;
  List<Map<String, dynamic>> _storeCoupons = const [];
  String? _couponCode;

  @override
  void initState() {
    super.initState();
    _loadAddresses();
    _loadCharges();
    _loadWallet();
    _loadCoupons();
  }

  /// Fresh shop fee rules. Search-order path has no Store object with fees.
  Future<void> _loadCharges() async {
    try {
      final data = await sl<ApiClient>().get('/store/${widget.store.id}');
      if (!mounted) return;
      setState(() => _charges = data as Map<String, dynamic>);
    } catch (_) {}
  }

  Future<void> _loadWallet() async {
    try {
      final data = await sl<ApiClient>().get('/customer/wallet');
      if (!mounted) return;
      setState(() => _walletBalance = ((data as Map)['balance'] as num?)?.toDouble() ?? 0);
    } catch (_) {}
  }

  Future<void> _loadCoupons() async {
    try {
      final data = await sl<ApiClient>().get('/customer/coupons');
      if (!mounted) return;
      final all = (data as List).cast<Map<String, dynamic>>();
      setState(() => _storeCoupons = all
          .where((c) => c['store']?.toString() == widget.store.id && c['status'] == 'unused')
          .toList());
    } catch (_) {}
  }

  Future<void> _loadAddresses() async {
    try {
      final list = await sl<GetAddresses>().call();
      if (!mounted) return;
      setState(() {
        _addrLoading = false;
        if (_selected == null && list.isNotEmpty) _selected = list.first;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _addrLoading = false);
    }
  }

  Future<void> _chooseAddress() async {
    final picked = await Navigator.of(context).push<CustomerAddress>(
      MaterialPageRoute(builder: (_) => const AddressScreen()),
    );
    if (picked != null && mounted) setState(() => _selected = picked);
    await _loadAddresses();
  }

  Future<void> _orderNow(CartState cart) async {
    final addr = _selected;
    if (addr == null) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Select a delivery address')));
      return;
    }
    if ((addr.phone ?? '').trim().length < 10) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Add a 10-digit phone number in this address')));
      return;
    }
    final bill = _makeBill(cart.total, _charges, widget.store, addr,
        freeDelivery: cart.lines.any((l) => l.item.freeDelivery));
    final walletUse = (_useWallet && _walletBalance > 0)
        ? (_walletBalance < bill.total ? _walletBalance : bill.total)
        : 0.0;
    context.read<OrderBloc>().add(OrderCheckoutRequested(
      storeId: widget.store.id,
      lines: cart.lines,
      address: addr.title,
      phone: addr.phone!.trim(),
      lat: addr.lat,
      lng: addr.lng,
      walletUse: walletUse,
      couponCode: _couponCode,
    ));
  }

  // UPI first, like scanner: pay in browser, order born on success.
  Future<void> _payFirst(String url, String ref) async {
    try {
      final uri = Uri.parse(url);
      if (!await launchUrl(uri, mode: LaunchMode.inAppBrowserView)) {
        throw Exception('open link');
      }
      final ds = sl<OrderRemoteDataSource>();
      for (var i = 0; i < 40; i++) {
        await Future.delayed(const Duration(seconds: 3));
        if (!mounted) return;
        final state = await ds.tspStatus(ref);
        if (state == 'COMPLETED') {
          final order = await ds.tspOrder(ref);
          if (!mounted) return;
          context.read<CartBloc>().add(CartCleared());
          _afterOrder(order['order_id']?.toString() ?? '');
          return;
        }
        if (state == 'FAILED') break;
      }
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Payment pending. Check Orders later.')));
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Online pay failed. Nothing ordered.')));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('Cart · ${widget.store.name}')),
      body: BlocConsumer<OrderBloc, OrderState>(
        listener: (context, state) {
          if (state is OrderCheckoutDone) {
            context.read<CartBloc>().add(CartCleared());
            _afterOrder(state.orderId);
          }
          if (state is OrderCheckoutReady) {
            _payFirst(state.redirectUrl, state.ref);
          }
          if (state is OrderPlaced) {
            context.read<CartBloc>().add(CartCleared());
            if (state.order.paymentStatus == 'paid') {
              _afterOrder(state.order.orderId);
            } else {
              _payOnline(state.order.orderId);
            }
          }
          if (state is OrderError) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(content: Text(state.message), backgroundColor: AppColors.danger),
            );
          }
        },
        builder: (context, orderState) {
          return BlocBuilder<CartBloc, CartState>(
            builder: (context, cart) {
              if (cart.lines.isEmpty) {
                return const Center(child: Text('Your cart is empty', style: TextStyle(color: AppColors.subtle)));
              }
              return ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  for (final line in cart.lines)
                    Card(
                      margin: const EdgeInsets.only(bottom: 8),
                      child: ListTile(
                        title: Text(line.item.name, style: const TextStyle(fontWeight: FontWeight.w600)),
                        subtitle: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('Rs. ${line.unitPrice.toStringAsFixed(0)} each'),
                            if (line.comboLabel.isNotEmpty)
                              Text(line.comboLabel,
                                  style: const TextStyle(fontSize: 12, color: AppColors.subtle)),
                          ],
                        ),
                        trailing: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            IconButton(
                              icon: const Icon(Icons.remove_circle_outline, color: AppColors.coral),
                              onPressed: () => context.read<CartBloc>().add(
                                CartQuantitySet(line.key, line.quantity - 1),
                              ),
                            ),
                            Text('${line.quantity}', style: const TextStyle(fontWeight: FontWeight.bold)),
                            IconButton(
                              icon: const Icon(Icons.add_circle_outline, color: AppColors.coral),
                              onPressed: () => context.read<CartBloc>().add(
                                CartQuantitySet(line.key, line.quantity + 1),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      const Text('Delivery address', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: AppColors.navy)),
                      const Spacer(),
                      TextButton(
                        onPressed: _chooseAddress,
                        child: Text(_selected == null ? 'Add' : 'Change'),
                      ),
                    ],
                  ),
                  if (_addrLoading)
                    Container(
                      height: 72,
                      decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(12)),
                    )
                  else if (_selected == null)
                    OutlinedButton.icon(
                      onPressed: _chooseAddress,
                      icon: const Icon(Icons.add_location_alt_outlined),
                      label: const Text('Select or add address'),
                    )
                  else
                    Card(
                      margin: EdgeInsets.zero,
                      child: ListTile(
                        leading: const Icon(Icons.location_on, color: AppColors.coral),
                        title: Text(_selected!.label.toUpperCase(),
                            style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12, color: AppColors.coral)),
                        subtitle: Text(_selected!.title, maxLines: 2, overflow: TextOverflow.ellipsis),
                        onTap: _chooseAddress,
                      ),
                    ),
                  const SizedBox(height: 12),
                  Builder(
                    builder: (context) {
                      final couponFreeFee = _couponCode != null &&
                          _storeCoupons.any((c) =>
                              c['code'] == _couponCode && c['kind'] == 'delivery');
                      final bill = _makeBill(cart.total, _charges, widget.store, _selected,
                          freeDelivery: cart.lines.any((l) => l.item.freeDelivery) || couponFreeFee);
                      final mealCoupons = _couponCode != null
                          ? _storeCoupons.where((c) =>
                              c['code'] == _couponCode && c['kind'] == 'meal')
                          : <Map<String, dynamic>>[];
                      final mealOff = mealCoupons.isNotEmpty
                          ? (bill.total < 200 ? bill.total : 200.0)
                          : 0.0;
                      final afterCoupon = bill.total - mealOff;
                      final walletUse = (_useWallet && _walletBalance > 0)
                          ? (_walletBalance < afterCoupon ? _walletBalance : afterCoupon)
                          : 0.0;
                      Widget row(String label, String value, {bool bold = false, Color? valueColor}) => Padding(
                            padding: const EdgeInsets.symmetric(vertical: 3),
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(label,
                                    style: TextStyle(
                                        fontSize: bold ? 16 : 14,
                                        fontWeight: bold ? FontWeight.w700 : FontWeight.w400,
                                        color: AppColors.navy)),
                                Text(value,
                                    style: TextStyle(
                                        fontSize: bold ? 18 : 14,
                                        fontWeight: bold ? FontWeight.bold : FontWeight.w600,
                                        color: valueColor ?? AppColors.navy)),
                              ],
                            ),
                          );
                      final freeGroups = <String, int>{};
                      final freeQtyByKey = <String, int>{};
                      for (final l in cart.lines) {
                        if (l.item.hasBogo) {
                          // Same dish + variant counts together, addons ignored.
                          // Free comes plain. Strict variant groups.
                          final key = '${l.item.id}|${l.variantName ?? ''}';
                          freeQtyByKey[key] = (freeQtyByKey[key] ?? 0) + l.quantity;
                        }
                      }
                      for (final l in cart.lines) {
                        if (!l.item.hasBogo) continue;
                        final key = '${l.item.id}|${l.variantName ?? ''}';
                        final qty = freeQtyByKey[key] ?? 0;
                        if (qty <= 0) continue;
                        final free = (qty ~/ l.item.bogoBuyX) * l.item.bogoGetY;
                        if (free > 0) freeGroups[l.item.name] = (freeGroups[l.item.name] ?? 0) + (free > 5 ? 5 : free);
                        freeQtyByKey[key] = 0;
                      }
                      return Column(
                        children: [
                          row('Subtotal', 'Rs. ${bill.subtotal.toStringAsFixed(0)}'),
                          if (bill.fee > 0)
                            row('Delivery fee', 'Rs. ${bill.fee.toStringAsFixed(0)}')
                          else
                            row('Delivery', 'FREE', valueColor: AppColors.success),
                          if (bill.gstPercent > 0)
                            row(
                              bill.gstInclusive
                                  ? 'GST ${bill.gstPercent.toStringAsFixed(0)}% (included)'
                                  : 'GST ${bill.gstPercent.toStringAsFixed(0)}%',
                              'Rs. ${bill.gstAmount.toStringAsFixed(0)}',
                            ),
                          if (_walletBalance > 0)
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Row(
                                  children: [
                                    const Text('Use Wallet',
                                        style: TextStyle(fontSize: 14, fontWeight: FontWeight.w400, color: AppColors.navy)),
                                    const SizedBox(width: 6),
                                    Text('(Rs. ${_walletBalance.toStringAsFixed(0)})',
                                        style: const TextStyle(fontSize: 12, color: AppColors.subtle)),
                                  ],
                                ),
                                Switch(
                                  value: _useWallet,
                                  activeThumbColor: AppColors.coral,
                                  onChanged: (v) => setState(() => _useWallet = v),
                                ),
                              ],
                            ),
                          if (_storeCoupons.isNotEmpty)
                            Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                for (final c in _storeCoupons)
                                  Card(
                                    margin: const EdgeInsets.only(bottom: 8),
                                    child: Padding(
                                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                                      child: Row(
                                        children: [
                                          Container(
                                            width: 38,
                                            height: 38,
                                            decoration: BoxDecoration(
                                              color: AppColors.coral.withValues(alpha: 0.12),
                                              borderRadius: BorderRadius.circular(10),
                                            ),
                                            child: Icon(
                                              c['kind'] == 'meal'
                                                  ? Icons.fastfood_outlined
                                                  : Icons.delivery_dining_outlined,
                                              color: AppColors.coral,
                                              size: 20,
                                            ),
                                          ),
                                          const SizedBox(width: 10),
                                          Expanded(
                                            child: Column(
                                              crossAxisAlignment: CrossAxisAlignment.start,
                                              children: [
                                                Text(
                                                  c['kind'] == 'meal' ? 'Rs. 200 Food Coupon' : 'Free Delivery Coupon',
                                                  style: const TextStyle(
                                                      fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.navy),
                                                ),
                                                Text(
                                                  (c['code']?.toString() ?? ''),
                                                  style: const TextStyle(fontSize: 11, color: AppColors.subtle),
                                                ),
                                              ],
                                            ),
                                          ),
                                          Builder(
                                            builder: (_) {
                                              final applied = _couponCode == c['code']?.toString();
                                              return TextButton(
                                                onPressed: () => setState(() => _couponCode =
                                                    applied ? null : c['code']?.toString()),
                                                child: Text(
                                                  applied ? 'Applied ✓' : 'Apply',
                                                  style: TextStyle(
                                                      color: applied ? AppColors.success : AppColors.coral,
                                                      fontWeight: FontWeight.w700),
                                                ),
                                              );
                                            },
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                              ],
                            ),
                          if (walletUse > 0)
                            row('Wallet', '-Rs. ${walletUse.toStringAsFixed(0)}', valueColor: AppColors.success),
                          if (mealOff > 0)
                            row('Coupon ${_couponCode ?? ''}', '-Rs. ${mealOff.toStringAsFixed(0)}',
                                valueColor: AppColors.success),
                          for (final e in freeGroups.entries)
                            row('${e.key} FREE x ${e.value}', 'Rs. 0', valueColor: AppColors.success),
                          const Divider(),
                          row(
                            'To Pay',
                            'Rs. ${(afterCoupon - walletUse).toStringAsFixed(0)}',
                            bold: true,
                            valueColor: AppColors.coral,
                          ),
                        ],
                      );
                    },
                  ),
                  const SizedBox(height: 12),
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.coral,
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(vertical: 14),
                      ),
                      onPressed: orderState is OrderPlacing ? null : () => _orderNow(cart),
                      child: orderState is OrderPlacing
                          ? const SizedBox(height: 20, width: 20,
                              child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                          : const Text('Order Now'),
                    ),
                  ),
                ],
              );
            },
          );
        },
      ),
    );
  }

  void _afterOrder(String orderId) {
    _maybeScratchPopup(orderId).then((scratch) {
      if (!mounted) return;
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(builder: (_) => TrackingScreen(orderId: orderId)),
      );
      if (scratch == true && mounted) {
        Navigator.of(context).push(
          MaterialPageRoute(builder: (_) => const ScratchCardsScreen(autoOpenLatest: true)),
        );
      }
    });
  }

  // Gateway UPI: open checkout, poll on return, then normal flow.
  Future<void> _payOnline(String orderId) async {
    try {
      final ds = sl<OrderRemoteDataSource>();
      final pay = await ds.tspPay(orderId);
      if (pay['state'] == 'COMPLETED') {
        _afterOrder(orderId);
        return;
      }
      final url = pay['redirect_url']?.toString() ?? '';
      final ref = pay['ref']?.toString() ?? '';
      if (url.isEmpty || ref.isEmpty) throw Exception('pay link');
      final uri = Uri.parse(url);
      if (!await launchUrl(uri, mode: LaunchMode.externalApplication)) {
        throw Exception('open link');
      }
      // Back in app: poll truth, not hope.
      for (var i = 0; i < 40; i++) {
        await Future.delayed(const Duration(seconds: 3));
        if (!mounted) return;
        final state = await ds.tspStatus(ref);
        if (state == 'COMPLETED') {
          _afterOrder(orderId);
          return;
        }
        if (state == 'FAILED') break;
      }
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Payment pending. Check Orders later.')));
      _afterOrder(orderId);
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Online pay failed. Order kept unpaid.')));
    }
  }

  Future<dynamic> _maybeScratchPopup(String orderId) async {
    // Newest locked card for this order. None: straight to tracking.
    try {
      final data = await sl<ApiClient>().get('/customer/scratch-cards');
      final cards = (data as List)
          .map((e) => ScratchCardModel.fromJson(e as Map<String, dynamic>))
          .where((c) => c.status == 'locked')
          .toList();
      if (cards.isEmpty || !mounted) return false;
      final mine = cards.firstWhere((c) => c.orderId == orderId, orElse: () => cards.first);
      if (!mounted) return false;
      return await showDialog(
        context: context,
        barrierDismissible: false,
        builder: (_) => ScratchGiftDialog(card: mine, seconds: 15),
      );
    } catch (_) {
      return false;
    }
  }
}
