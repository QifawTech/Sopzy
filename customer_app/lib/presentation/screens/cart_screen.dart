import 'dart:math' as math;
import '../../core/widgets/toast.dart';

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../core/config/location_prefs.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/app_image.dart';
import '../../data/datasources/api_client.dart';
import '../../data/datasources/order_datasource.dart';
import '../../domain/entities/entities.dart';
import '../../domain/usecases/usecases.dart';
import '../blocs/cart/cart_bloc.dart';
import '../blocs/order/order_bloc.dart';
import '../widgets/veg_mark.dart';
import 'location_screen.dart';
import 'tracking_screen.dart';
import 'group_tracking_screen.dart';
import 'scratch_cards_screen.dart';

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

class _Bill {
  final double subtotal;
  final double fee;
  final double deliveryGstPercent;
  final double deliveryGst;
  final double gstPercent;
  final double gstAmount;
  final bool gstInclusive;
  final bool gstExempt;
  final String gstLabel;
  final double total;
  const _Bill({
    required this.subtotal,
    required this.fee,
    required this.gstPercent,
    required this.gstAmount,
    required this.gstInclusive,
    required this.total,
    this.deliveryGstPercent = 0,
    this.deliveryGst = 0,
    this.gstExempt = false,
    this.gstLabel = '',
  });
}

/// Same math as backend distance fee + GST. Shop pin to address pin.
/// Runs on every address change, same second. Like Swiggy.
/// ANY free rule: one free-delivery dish waives the customer fee.
_Bill _makeBill(
  double subtotal,
  Map<String, dynamic>? charges,
  Store fallback,
  CustomerAddress? addr, {
  bool freeDelivery = false,
}) {
  final type =
      ((charges?['type'] ?? fallback.type)?.toString()) ?? 'restaurant';
  final gstOn =
      (charges?['gst_enabled'] ?? fallback.gstEnabled) as bool? ?? false;
  final gstExempt =
      gstOn &&
      ((charges?['gst_exempt'] ?? fallback.gstExempt) as bool? ?? false);
  final gstP =
      ((charges?['gst_percent'] as num?)?.toDouble()) ?? fallback.gstPercent;
  final inclusive =
      (charges?['gst_inclusive'] ?? fallback.gstInclusive) as bool? ?? false;
  double fee;
  if (freeDelivery) {
    fee = 0.0;
  } else if (type == 'restaurant' ||
      type == 'food_court' ||
      type == 'cafe' ||
      type == 'tea_shop') {
    final base =
        ((charges?['cust_base'] as num?)?.toDouble()) ?? fallback.custBase;
    final rate =
        ((charges?['cust_per_km'] as num?)?.toDouble()) ?? fallback.custPerKm;
    final free =
        ((charges?['cust_free_km'] as num?)?.toDouble()) ?? fallback.custFreeKm;
    final slat = ((charges?['lat'] as num?)?.toDouble()) ?? fallback.lat;
    final slng = ((charges?['lng'] as num?)?.toDouble()) ?? fallback.lng;
    if (slat == null ||
        slng == null ||
        addr?.lat == null ||
        addr?.lng == null) {
      fee = base;
    } else {
      final km = _kmBetween(slat, slng, addr!.lat, addr.lng);
      final paid = km - free;
      fee = base + rate * (paid > 0 ? paid : 0);
    }
  } else {
    final feeOn =
        (charges?['delivery_fee_enabled'] ?? fallback.deliveryFeeEnabled)
            as bool? ??
        false;
    final feeVal =
        ((charges?['delivery_fee'] ?? fallback.deliveryFee) as num?)
            ?.toDouble() ??
        0;
    fee = feeOn ? feeVal : 0.0;
  }
  final pct = gstOn && !gstExempt ? gstP : 0.0;
  final deliveryGstPercent = fee > 0
      ? ((charges?['delivery_gst_percent'] as num?)?.toDouble() ?? 0)
      : 0.0;
  final deliveryGst = fee * deliveryGstPercent / 100;
  double gstAmt;
  double total;
  if (gstExempt) {
    gstAmt = 0;
    total = subtotal + fee + deliveryGst;
  } else if (inclusive) {
    gstAmt = subtotal - subtotal / (1 + pct / 100);
    total = subtotal + fee + deliveryGst;
  } else {
    gstAmt = subtotal * pct / 100;
    total = subtotal + fee + deliveryGst + gstAmt;
  }
  double r2(double v) => (v * 100).round() / 100;
  return _Bill(
    subtotal: r2(subtotal),
    fee: r2(fee),
    deliveryGstPercent: deliveryGstPercent,
    deliveryGst: r2(deliveryGst),
    gstPercent: pct,
    gstAmount: r2(gstAmt),
    gstInclusive: inclusive && !gstExempt,
    gstExempt: gstExempt,
    total: r2(total),
    gstLabel: gstExempt
        ? 'GST Exempt'
        : inclusive
        ? 'GST ${pct.toStringAsFixed(0)}% (included)'
        : 'GST ${pct.toStringAsFixed(0)}%',
  );
}


class _PgCharge {
  final double percent;
  final double gstPercent;
  final double fee;
  final double feeGst;
  final double total;
  const _PgCharge({
    required this.percent,
    required this.gstPercent,
    required this.fee,
    required this.feeGst,
    required this.total,
  });
}

_PgCharge _pgCharge(double base, double percent, double gstPercent) {
  double r2(double v) => (v * 100).round() / 100;
  final rate = percent.clamp(0, 100).toDouble();
  final gstRate = gstPercent.clamp(0, 100).toDouble();
  if (base <= 0 || rate <= 0) {
    return _PgCharge(
      percent: rate,
      gstPercent: gstRate,
      fee: 0,
      feeGst: 0,
      total: 0,
    );
  }
  final factor = 1 - (rate / 100) * (1 + gstRate / 100);
  var total = factor > 0 ? base / factor : base;
  var fee = 0.0;
  var feeGst = 0.0;
  for (var i = 0; i < 8; i++) {
    fee = r2(total * rate / 100);
    feeGst = r2(fee * gstRate / 100);
    final corrected = r2(base + fee + feeGst);
    if (corrected == total) break;
    total = corrected;
  }
  fee = r2(total * rate / 100);
  feeGst = r2(fee * gstRate / 100);
  return _PgCharge(
    percent: rate,
    gstPercent: gstRate,
    fee: fee,
    feeGst: feeGst,
    total: r2(base + fee + feeGst),
  );
}

/// Everything the bill card and the bottom bar both need.
class _Totals {
  final _Bill bill;
  final double mealOff;
  final double afterCoupon;
  final double walletUse;
  final double payBase;
  final double pgPercent;
  final double pgGstPercent;
  final double pgFee;
  final double pgFeeGst;
  final double toPay;
  final Map<String, int> freeGroups;
  const _Totals({
    required this.bill,
    required this.mealOff,
    required this.afterCoupon,
    required this.walletUse,
    required this.payBase,
    required this.pgPercent,
    required this.pgGstPercent,
    required this.pgFee,
    required this.pgFeeGst,
    required this.toPay,
    required this.freeGroups,
  });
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
  double _walletBalance = 0;
  bool _useWallet = false;
  List<Map<String, dynamic>> _storeCoupons = const [];
  String? _couponCode;
  Map<String, Map<String, dynamic>> _storeCharges = {};
  Map<String, dynamic>? _multiQuote;
  String? _quoteKey;
  String? _quoteError;
  String? _effStoreId;

  @override
  void initState() {
    super.initState();
    _effStoreId = widget.store.id;
    _loadAddresses();
    _loadCharges();
    _loadWallet();
    _loadCoupons();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _refreshMultiQuote(context.read<CartBloc>().state);
    });
  }

  /// Single-store mode must follow the cart, not the store page that opened it.
  Store _singleStore(CartState cart) {
    if (cart.lines.isEmpty) return widget.store;
    final first = cart.lines.first;
    return Store(
      id: first.storeId,
      name: first.storeName ?? widget.store.name,
      storeId: '',
      logo: first.storeLogo ?? widget.store.logo,
      type: first.storeType ?? widget.store.type,
    );
  }

  /// Fresh shop fee rules. Search-order path has no Store object with fees.
  Future<void> _loadCharges([String? storeId]) async {
    final id = storeId ?? widget.store.id;
    if (id.isEmpty) return;
    try {
      final data = await sl<ApiClient>().get('/store/$id');
      if (!mounted) return;
      setState(() {
        _storeCharges = {..._storeCharges, id: data as Map<String, dynamic>};
      });
    } catch (_) {}
  }

  Future<void> _loadWallet() async {
    try {
      final data = await sl<ApiClient>().get('/customer/wallet');
      if (!mounted) return;
      setState(
        () => _walletBalance =
            ((data as Map)['balance'] as num?)?.toDouble() ?? 0,
      );
    } catch (_) {}
  }

  Future<void> _loadCoupons([String? storeId]) async {
    final id = storeId ?? widget.store.id;
    if (id.isEmpty) return;
    try {
      final data = await sl<ApiClient>().get('/customer/coupons');
      if (!mounted) return;
      final all = (data as List).cast<Map<String, dynamic>>();
      setState(
        () => _storeCoupons = all
            .where(
              (c) => c['store']?.toString() == id && c['status'] == 'unused',
            )
            .toList(),
      );
    } catch (_) {}
  }

  Future<void> _loadAddresses() async {
    try {
      final list = await sl<GetAddresses>().call();
      CustomerAddress? preferred;
      var homeChanged = false;
      try {
        final homeAddress = await LocationPrefs.address();
        final homeLabel = await LocationPrefs.label();
        final homeLat = await LocationPrefs.lat();
        final homeLng = await LocationPrefs.lng();
        final cartAddress = await LocationPrefs.cartAddress();
        final cartLabel = await LocationPrefs.cartLabel();
        final cartLat = await LocationPrefs.cartLat();
        final cartLng = await LocationPrefs.cartLng();
        final cartBase = await LocationPrefs.cartBase();
        final homeMatch = _matchAddress(
          list,
          homeAddress,
          homeLabel,
          homeLat,
          homeLng,
        );
        final cartMatch = cartAddress == null
            ? null
            : _matchAddress(list, cartAddress, cartLabel, cartLat, cartLng);
        if (cartMatch != null) {
          homeChanged = cartBase != (homeAddress ?? '');
          if (homeChanged) {
            await LocationPrefs.clearCart();
            preferred = homeMatch;
          } else {
            preferred = cartMatch;
          }
        } else {
          if (cartAddress != null) await LocationPrefs.clearCart();
          preferred = homeMatch;
        }
      } catch (_) {}
      if (!mounted) return;
      setState(() {
        _addrLoading = false;
        if (homeChanged) {
          _selected = preferred;
        } else {
          _selected ??= preferred;
        }
      });
      if (mounted) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) _refreshMultiQuote(context.read<CartBloc>().state);
        });
      }
    } catch (_) {
      if (!mounted) return;
      setState(() => _addrLoading = false);
    }
  }

  CustomerAddress? _matchAddress(
    List<CustomerAddress> list,
    String? address,
    String? label,
    double? lat,
    double? lng,
  ) {
    if (address != null) {
      for (final a in list) {
        if (a.address == address && a.label == label) return a;
      }
      for (final a in list) {
        if (a.address == address) return a;
      }
    }
    if (lat != null && lng != null) {
      for (final a in list) {
        if ((a.lat - lat).abs() < 0.0005 && (a.lng - lng).abs() < 0.0005) {
          return a;
        }
      }
    }
    return null;
  }

  Future<void> _chooseAddress() async {
    final result = await Navigator.of(context).push<Object?>(
      MaterialPageRoute(
        builder: (_) => const LocationScreen(detailsAfterPick: true),
      ),
    );
    if (result is CustomerAddress && mounted) {
      setState(() => _selected = result);
      await _saveCartAddress(result);
    }
    await _loadAddresses();
  }

  Future<void> _saveCartAddress(CustomerAddress a) async {
    var home = '';
    try {
      home = await LocationPrefs.address() ?? '';
    } catch (_) {}
    await LocationPrefs.saveCart(
      address: a.address,
      lat: a.lat,
      lng: a.lng,
      label: a.label,
      subtitle: a.title,
      base: home,
    );
  }

  Future<void> _refreshMultiQuote(CartState cart) async {
    if (!cart.isMultiStore || _selected == null) return;
    final ids = cart.storeIds;
    final key = '${ids.join(',')}|${_selected!.lat},${_selected!.lng}';
    if (key == _quoteKey && _multiQuote != null) return;
    final ds = sl<OrderRemoteDataSource>();
    final charges = <String, Map<String, dynamic>>{};
    try {
      for (final id in ids) {
        try {
          final data = await sl<ApiClient>().get('/store/$id');
          charges[id] = data as Map<String, dynamic>;
        } catch (_) {}
      }
      final quote = await ds.multiQuote(
        storeIds: ids,
        lat: _selected!.lat,
        lng: _selected!.lng,
      );
      if (!mounted) return;
      setState(() {
        _storeCharges = charges;
        _multiQuote = quote;
        _quoteKey = key;
        _quoteError = null;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _multiQuote = null;
        _quoteKey = key;
        _quoteError = e.toString().replaceFirst('Exception: ', '');
      });
      showAppToast(context, _quoteError ?? 'Could not combine these stores');
    }
  }

  _Bill _multiBill(CartState cart) {
    final byStore = <String, List<CartLine>>{};
    for (final line in cart.lines) {
      byStore.putIfAbsent(line.storeId, () => []).add(line);
    }
    var subtotal = 0.0;
    var gst = 0.0;
    var exempt = true;
    for (final entry in byStore.entries) {
      final lines = entry.value;
      final storeTotal = lines.fold<double>(0, (sum, l) => sum + l.rowTotal);
      final first = lines.first;
      final fallback = Store(
        id: entry.key,
        name: first.storeName ?? 'Store',
        storeId: '',
        type: first.storeType ?? 'restaurant',
      );
      final bill = _makeBill(
        storeTotal,
        _storeCharges[entry.key],
        fallback,
        _selected,
        freeDelivery: true,
      );
      subtotal += bill.gstInclusive
          ? bill.subtotal - bill.gstAmount
          : bill.subtotal;
      gst += bill.gstAmount;
      exempt = exempt && bill.gstExempt;
    }
    final fee = ((_multiQuote?['delivery_fee'] as num?)?.toDouble()) ?? 0;
    final deliveryGstPercent =
        ((_multiQuote?['delivery_gst_percent'] as num?)?.toDouble()) ?? 0;
    final deliveryGst = ((_multiQuote?['delivery_gst'] as num?)?.toDouble()) ??
        (fee * deliveryGstPercent / 100);
    double r2(double v) => (v * 100).round() / 100;
    return _Bill(
      subtotal: r2(subtotal),
      fee: r2(fee),
      deliveryGstPercent: deliveryGstPercent,
      deliveryGst: r2(deliveryGst),
      gstPercent: 0,
      gstAmount: r2(gst),
      gstInclusive: false,
      gstExempt: exempt && gst == 0,
      total: r2(subtotal + gst + fee + deliveryGst),
      gstLabel: exempt && gst == 0 ? 'GST Exempt' : 'GST (all stores)',
    );
  }

  _Totals _totals(CartState cart) {
    final couponFreeFee =
        !cart.isMultiStore &&
        _couponCode != null &&
        _storeCoupons.any(
          (c) => c['code'] == _couponCode && c['kind'] == 'delivery',
        );
    final bill = cart.isMultiStore
        ? _multiBill(cart)
        : _makeBill(
            cart.total,
            _storeCharges[cart.lines.isEmpty
                ? widget.store.id
                : cart.lines.first.storeId],
            _singleStore(cart),
            _selected,
            freeDelivery:
                cart.lines.any((l) => l.item.freeDelivery) || couponFreeFee,
          );
    final mealApplied =
        !cart.isMultiStore &&
        _couponCode != null &&
        _storeCoupons.any(
          (c) => c['code'] == _couponCode && c['kind'] == 'meal',
        );
    final mealOff = mealApplied ? (bill.total < 200 ? bill.total : 200.0) : 0.0;
    double r2(double v) => (v * 100).round() / 100;
    final afterCoupon = r2(bill.total - mealOff);
    final walletUse = (_useWallet && _walletBalance > 0)
        ? r2(_walletBalance < afterCoupon ? _walletBalance : afterCoupon)
        : 0.0;
    final payBase = r2(afterCoupon - walletUse);
    final pgPercent = cart.isMultiStore
        ? ((_multiQuote?['pg_fee_percent'] as num?)?.toDouble() ?? 0)
        : ((_storeCharges[cart.lines.isEmpty
                      ? widget.store.id
                      : cart.lines.first.storeId]?['pg_fee_percent']
                  as num?)
              ?.toDouble() ??
          0);
    final pgGstPercent = cart.isMultiStore
        ? ((_multiQuote?['pg_fee_gst_percent'] as num?)?.toDouble() ?? 18)
        : ((_storeCharges[cart.lines.isEmpty
                      ? widget.store.id
                      : cart.lines.first.storeId]?['pg_fee_gst_percent']
                  as num?)
              ?.toDouble() ??
          18);
    final pg = _pgCharge(payBase, pgPercent, pgGstPercent);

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
      if (free > 0) {
        freeGroups[l.item.name] =
            (freeGroups[l.item.name] ?? 0) + (free > 5 ? 5 : free);
      }
      freeQtyByKey[key] = 0;
    }

    return _Totals(
      bill: bill,
      mealOff: mealOff,
      afterCoupon: afterCoupon,
      walletUse: walletUse,
      payBase: payBase,
      pgPercent: pg.percent,
      pgGstPercent: pg.gstPercent,
      pgFee: pg.fee,
      pgFeeGst: pg.feeGst,
      toPay: pg.total > 0 ? pg.total : payBase,
      freeGroups: freeGroups,
    );
  }

  Future<void> _orderNow(CartState cart) async {
    final addr = _selected;
    if (addr == null) {
      showAppToast(context, 'Select a delivery address');
      return;
    }
    if ((addr.phone ?? '').trim().length < 10) {
      showAppToast(context, 'Add a 10-digit phone number in this address');
      return;
    }
    // Wallet amount matches what the bill on screen shows.
    final t = _totals(cart);
    if (cart.isMultiStore) {
      if (_multiQuote == null) {
        showAppToast(context, 'Checking store distance...');
        _refreshMultiQuote(cart);
        return;
      }
      context.read<OrderBloc>().add(
        MultiStoreCheckoutRequested(
          lines: cart.lines,
          address: addr.title,
          phone: addr.phone!.trim(),
          lat: addr.lat,
          lng: addr.lng,
          walletUse: t.walletUse,
        ),
      );
      return;
    }
    context.read<OrderBloc>().add(
      OrderCheckoutRequested(
        storeId: cart.lines.isEmpty
            ? widget.store.id
            : cart.lines.first.storeId,
        lines: cart.lines,
        address: addr.title,
        phone: addr.phone!.trim(),
        lat: addr.lat,
        lng: addr.lng,
        walletUse: t.walletUse,
        couponCode: _couponCode,
      ),
    );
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
      showAppToast(context, 'Payment pending. Check Orders later.');
    } catch (_) {
      if (!mounted) return;
      showAppToast(context, 'Online pay failed. Nothing ordered.');
    }
  }

  // ── Build ──────────────────────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        surfaceTintColor: Colors.transparent,
        centerTitle: true,
        leadingWidth: 64,
        leading: SizedBox(
          height: 56,
          child: Center(
            child: GestureDetector(
              onTap: () => Navigator.of(context).maybePop(),
              behavior: HitTestBehavior.opaque,
              child: Container(
                width: 40,
                height: 40,
                decoration: const BoxDecoration(
                  shape: BoxShape.circle,
                  color: AppColors.white,
                  boxShadow: [
                    BoxShadow(
                      color: Color(0x22000000),
                      blurRadius: 8,
                      offset: Offset(0, 2),
                    ),
                  ],
                ),
                child: const Icon(Icons.arrow_back, size: 20, color: AppColors.navy),
              ),
            ),
          ),
        ),
        title: BlocBuilder<CartBloc, CartState>(
          builder: (context, cart) {
            final multi = cart.isMultiStore;
            return Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                Text(
                  multi ? 'Your cart' : _singleStore(cart).name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w800,
                    color: AppColors.navy,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  multi
                      ? '${cart.storeIds.length} stores · one delivery'
                      : 'Review your order',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w500,
                    color: AppColors.subtle,
                  ),
                ),
              ],
            );
          },
        ),
      ),
      bottomNavigationBar: _bottomBar(),
      body: BlocListener<CartBloc, CartState>(
        listener: (context, cart) {
          if (cart.isMultiStore) {
            _refreshMultiQuote(cart);
          } else if (cart.lines.isNotEmpty) {
            final sid = cart.lines.first.storeId;
            if (sid != _effStoreId) {
              _effStoreId = sid;
              if (sid != widget.store.id) _couponCode = null;
              _loadCharges(sid);
              _loadCoupons(sid);
            }
          }
        },
        child: BlocConsumer<OrderBloc, OrderState>(
          listener: (context, state) {
            if (state is OrderCheckoutDone) {
              context.read<CartBloc>().add(CartCleared());
              _afterOrder(state.orderId);
            }
            if (state is OrderCheckoutReady) {
              _payFirst(state.redirectUrl, state.ref);
            }
            if (state is MultiStoreCheckoutReady) {
              _payGroupFirst(state.redirectUrl, state.ref);
            }
            if (state is MultiStoreCheckoutDone) {
              context.read<CartBloc>().add(CartCleared());
              _afterGroup(state.groupId);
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
              showAppToast(context, state.message);
            }
          },
          builder: (context, orderState) {
            return BlocBuilder<CartBloc, CartState>(
              builder: (context, cart) {
                if (cart.lines.isEmpty) {
                  return const Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          Icons.shopping_bag_outlined,
                          size: 64,
                          color: AppColors.cardBorder,
                        ),
                        SizedBox(height: 12),
                        Text(
                          'Your cart is empty',
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                            color: AppColors.navy,
                          ),
                        ),
                        SizedBox(height: 4),
                        Text(
                          'Add something tasty to get started',
                          style: TextStyle(color: AppColors.subtle),
                        ),
                      ],
                    ),
                  );
                }
                final t = _totals(cart);
                final itemCount = cart.lines.fold<int>(
                  0,
                  (s, l) => s + l.quantity,
                );
                return ListView(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
                  children: [
                    // Items
                    if (cart.isMultiStore)
                      ..._storeCards(cart)
                    else
                      _sectionCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                ClipRRect(
                                  borderRadius: BorderRadius.circular(8),
                                  child: AppImage(
                                    image:
                                        _singleStore(cart).logo ??
                                        cart.lines.first.storeLogo,
                                    width: 38,
                                    height: 38,
                                    fallbackIcon: Icons.storefront,
                                    fallbackColor: AppColors.coral,
                                    fallbackSize: 21,
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        _singleStore(cart).name,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontSize: 15,
                                          fontWeight: FontWeight.w800,
                                          color: AppColors.navy,
                                        ),
                                      ),
                                      Text(
                                        '$itemCount item${itemCount == 1 ? '' : 's'}',
                                        style: const TextStyle(
                                          fontSize: 12,
                                          color: AppColors.subtle,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                            const Divider(height: 22),
                            for (var i = 0; i < cart.lines.length; i++)
                              _cartLine(
                                cart.lines[i],
                                i != cart.lines.length - 1,
                              ),
                          ],
                        ),
                      ),

                    // Coupons (disabled when combining stores)
                    if (!cart.isMultiStore && _storeCoupons.isNotEmpty)
                      _sectionCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            _cardTitle(
                              Icons.local_offer_outlined,
                              'Offers & coupons',
                            ),
                            const SizedBox(height: 10),
                            for (final c in _storeCoupons) _couponTile(c),
                          ],
                        ),
                      ),

                    // Address
                    if (_addrLoading || _selected != null)
                      _sectionCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: _cardTitle(
                                    Icons.location_on_outlined,
                                    'Delivery address',
                                  ),
                                ),
                                if (!_addrLoading && _selected != null)
                                  TextButton(
                                    onPressed: _chooseAddress,
                                    style: TextButton.styleFrom(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 8,
                                      ),
                                      minimumSize: const Size(0, 32),
                                    ),
                                    child: const Text(
                                      'Change',
                                      style: TextStyle(
                                        color: AppColors.coral,
                                        fontWeight: FontWeight.w800,
                                      ),
                                    ),
                                  ),
                              ],
                            ),
                            const SizedBox(height: 8),
                            if (_addrLoading)
                              Container(
                                height: 56,
                                decoration: BoxDecoration(
                                  color: AppColors.mutedBg,
                                  borderRadius: BorderRadius.circular(12),
                                ),
                              )
                            else if (_selected == null)
                              SizedBox(
                                width: double.infinity,
                                child: OutlinedButton.icon(
                                  onPressed: _chooseAddress,
                                  style: OutlinedButton.styleFrom(
                                    foregroundColor: AppColors.coral,
                                    side: const BorderSide(
                                      color: AppColors.coral,
                                    ),
                                    padding: const EdgeInsets.symmetric(
                                      vertical: 12,
                                    ),
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(12),
                                    ),
                                  ),
                                  icon: const Icon(
                                    Icons.add_location_alt_outlined,
                                  ),
                                  label: const Text(
                                    'Select or add address',
                                    style: TextStyle(
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                ),
                              )
                            else
                              InkWell(
                                onTap: _chooseAddress,
                                borderRadius: BorderRadius.circular(12),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      _selected!.label.toUpperCase(),
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w800,
                                        fontSize: 12,
                                        color: AppColors.coral,
                                        letterSpacing: 0.5,
                                      ),
                                    ),
                                    const SizedBox(height: 3),
                                    Text(
                                      _selected!.title,
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 14,
                                        color: AppColors.navy,
                                      ),
                                    ),
                                    if ((_selected!.phone ?? '').trim().length <
                                        10)
                                      const Padding(
                                        padding: EdgeInsets.only(top: 4),
                                        child: Text(
                                          'Add a 10-digit phone number',
                                          style: TextStyle(
                                            fontSize: 12,
                                            color: AppColors.danger,
                                          ),
                                        ),
                                      )
                                    else
                                      Padding(
                                        padding: const EdgeInsets.only(top: 3),
                                        child: Text(
                                          'Phone: ${_selected!.phone}',
                                          style: const TextStyle(
                                            fontSize: 12,
                                            color: AppColors.subtle,
                                          ),
                                        ),
                                      ),
                                  ],
                                ),
                              ),
                          ],
                        ),
                      ),

                    // Wallet
                    if (_walletBalance > 0)
                      _sectionCard(
                        padding: const EdgeInsets.fromLTRB(14, 8, 8, 8),
                        child: Row(
                          children: [
                            Container(
                              width: 38,
                              height: 38,
                              decoration: BoxDecoration(
                                color: AppColors.coral.withValues(alpha: 0.12),
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: const Icon(
                                Icons.account_balance_wallet_outlined,
                                color: AppColors.coral,
                                size: 20,
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Text(
                                    'Use wallet balance',
                                    style: TextStyle(
                                      fontSize: 14,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.navy,
                                    ),
                                  ),
                                  Text(
                                    'Available ₹${_walletBalance.toStringAsFixed(2)}',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: AppColors.subtle,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            Switch(
                              value: _useWallet,
                              activeThumbColor: AppColors.coral,
                              onChanged: (v) => setState(() => _useWallet = v),
                            ),
                          ],
                        ),
                      ),

                    // Bill
                    _sectionCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          _cardTitle(
                            Icons.receipt_long_outlined,
                            'Bill details',
                          ),
                          const SizedBox(height: 10),
                          _billRow(
                            t.bill.gstInclusive
                                ? 'Item total (incl. GST)'
                                : 'Item total',
                            '₹${t.bill.subtotal.toStringAsFixed(2)}',
                          ),
                          if (t.bill.fee > 0)
                            _billRow(
                              'Delivery fee',
                              '₹${t.bill.fee.toStringAsFixed(2)}',
                            )
                          else
                            _billRow(
                              'Delivery fee',
                              'FREE',
                              valueColor: AppColors.success,
                            ),
                          if (t.bill.deliveryGst > 0)
                            _billRow(
                              'GST on delivery (${t.bill.deliveryGstPercent.toStringAsFixed(2)}%)',
                              '₹${t.bill.deliveryGst.toStringAsFixed(2)}',
                            ),
                          if (t.bill.gstAmount > 0) ...[
                            _billRow(
                              t.bill.gstInclusive ? 'Incl. CGST' : 'CGST',
                              '₹${(t.bill.gstAmount / 2).toStringAsFixed(2)}',
                            ),
                            _billRow(
                              t.bill.gstInclusive ? 'Incl. SGST' : 'SGST',
                              '₹${(t.bill.gstAmount / 2).toStringAsFixed(2)}',
                            ),
                          ] else if (t.bill.gstExempt)
                            _billRow('GST', 'Exempt'),
                          if (t.mealOff > 0)
                            _billRow(
                              'Coupon ${_couponCode ?? ''}',
                              '−₹${t.mealOff.toStringAsFixed(2)}',
                              valueColor: AppColors.success,
                            ),
                          for (final e in t.freeGroups.entries)
                            _billRow(
                              '${e.key} FREE × ${e.value}',
                              '₹0.00',
                              valueColor: AppColors.success,
                            ),
                          const Divider(height: 18),
                          _billRow(
                            'Order amount',
                            '₹${t.afterCoupon.toStringAsFixed(2)}',
                          ),
                          if (t.walletUse > 0)
                            _billRow(
                              'Wallet',
                              '−₹${t.walletUse.toStringAsFixed(2)}',
                              valueColor: AppColors.success,
                            ),
                          if (t.pgPercent > 0 && t.pgFee > 0)
                            _billRow(
                              'Payment gateway fee (${t.pgPercent.toStringAsFixed(2)}%)',
                              '₹${t.pgFee.toStringAsFixed(2)}',
                            ),
                          if (t.pgFeeGst > 0)
                            _billRow(
                              'GST on gateway fee (${t.pgGstPercent.toStringAsFixed(2)}%)',
                              '₹${t.pgFeeGst.toStringAsFixed(2)}',
                            ),
                          const Divider(height: 22),
                          _billRow(
                            'Total payable',
                            '₹${t.toPay.toStringAsFixed(2)}',
                            bold: true,
                          ),
                        ],
                      ),
                    ),
                  ],
                );
              },
            );
          },
        ),
      ),
    );
  }

  List<Widget> _storeCards(CartState cart) {
    final byStore = <String, List<CartLine>>{};
    for (final line in cart.lines) {
      byStore.putIfAbsent(line.storeId, () => []).add(line);
    }
    return [
      for (final entry in byStore.entries)
        _storeCard(entry.value, showGst: cart.isMultiStore),
    ];
  }

  Widget _storeCard(List<CartLine> lines, {bool showGst = false}) {
    final first = lines.first;
    final count = lines.fold<int>(0, (s, l) => s + l.quantity);
    final storeTotal = lines.fold<double>(0, (s, l) => s + l.rowTotal);
    final bill = _makeBill(
      storeTotal,
      _storeCharges[first.storeId],
      Store(
        id: first.storeId,
        name: first.storeName ?? 'Store',
        storeId: '',
        type: first.storeType ?? 'restaurant',
      ),
      _selected,
      freeDelivery: true,
    );
    return _sectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(8),
                child: AppImage(
                  image: first.storeLogo,
                  width: 38,
                  height: 38,
                  fallbackIcon: Icons.storefront,
                  fallbackColor: AppColors.coral,
                  fallbackSize: 21,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      first.storeName ?? 'Store',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                        color: AppColors.navy,
                      ),
                    ),
                    Text(
                      '$count item${count == 1 ? '' : 's'}',
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.subtle,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const Divider(height: 22),
          for (var i = 0; i < lines.length; i++)
            _cartLine(lines[i], i != lines.length - 1),
          if (showGst) ...[
            const Divider(height: 18),
            if (bill.gstAmount > 0) ...[
              _billRow(
                bill.gstInclusive ? 'Incl. CGST' : 'CGST',
                '₹${(bill.gstAmount / 2).toStringAsFixed(2)}',
              ),
              _billRow(
                bill.gstInclusive ? 'Incl. SGST' : 'SGST',
                '₹${(bill.gstAmount / 2).toStringAsFixed(2)}',
              ),
            ] else if (bill.gstExempt)
              _billRow('GST', 'Exempt'),
          ],
        ],
      ),
    );
  }

  Widget _cartLine(CartLine line, bool divider) {
    return Column(
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Stack(
              clipBehavior: Clip.none,
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(8),
                  child: AppImage(
                    image: line.item.image,
                    width: 52,
                    height: 52,
                  ),
                ),
                Positioned(
                  left: 3,
                  top: 3,
                  child: Container(
                    padding: const EdgeInsets.all(2),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(3),
                    ),
                    child: VegMark(isVeg: line.item.isVeg, size: 10),
                  ),
                ),
              ],
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    line.item.name,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: AppColors.navy,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    '₹${line.unitPrice.toStringAsFixed(2)} each',
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.subtle,
                    ),
                  ),
                  if (line.comboLabel.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 2),
                      child: Text(
                        line.comboLabel,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.subtle,
                        ),
                      ),
                    ),
                  if (line.counterName != null && line.counterName!.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 2),
                      child: Text(
                        line.counterName!,
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: AppColors.coral,
                        ),
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                _QtyStepper(
                  qty: line.quantity,
                  onMinus: () => context.read<CartBloc>().add(
                    CartQuantitySet(line.key, line.quantity - 1),
                  ),
                  onPlus: () => context.read<CartBloc>().add(
                    CartQuantitySet(line.key, line.quantity + 1),
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  '₹${(line.unitPrice * line.quantity).toStringAsFixed(2)}',
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: AppColors.navy,
                  ),
                ),
              ],
            ),
          ],
        ),
        if (divider) const Divider(height: 22),
      ],
    );
  }

  // ── Bottom bar ─────────────────────────────────────────────────────────

  Widget _addressPromptBar() {
    return Container(
      decoration: const BoxDecoration(
        color: AppColors.white,
        boxShadow: [
          BoxShadow(
            color: Color(0x1F000000),
            blurRadius: 16,
            offset: Offset(0, -4),
          ),
        ],
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 14),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(Icons.send, color: AppColors.coral, size: 22),
                  SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      'Where would you like us to deliver this order?',
                      style: TextStyle(
                        fontSize: 19,
                        height: 1.25,
                        fontWeight: FontWeight.w800,
                        color: AppColors.navy,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              SizedBox(
                height: 52,
                child: ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.coral,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                  onPressed: _chooseAddress,
                  child: const Text(
                    'Add or Select address',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _bottomBar() {
    return BlocBuilder<CartBloc, CartState>(
      builder: (context, cart) {
        if (cart.lines.isEmpty) return const SizedBox.shrink();
        if (!_addrLoading && _selected == null) return _addressPromptBar();
        return BlocBuilder<OrderBloc, OrderState>(
          builder: (context, orderState) {
            final t = _totals(cart);
            final placing = orderState is OrderPlacing;
            return Container(
              decoration: const BoxDecoration(
                color: AppColors.white,
                boxShadow: [
                  BoxShadow(
                    color: Color(0x1F000000),
                    blurRadius: 16,
                    offset: Offset(0, -4),
                  ),
                ],
              ),
              child: SafeArea(
                top: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
                  child: Row(
                    children: [
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Text(
                            'TO PAY',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              color: AppColors.subtle,
                              letterSpacing: 1,
                            ),
                          ),
                          Text(
                            '₹${t.toPay.toStringAsFixed(2)}',
                            style: const TextStyle(
                              fontSize: 22,
                              fontWeight: FontWeight.w900,
                              color: AppColors.navy,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(width: 18),
                      Expanded(
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            SizedBox(
                              height: 52,
                              child: ElevatedButton(
                                style: ElevatedButton.styleFrom(
                                  backgroundColor: AppColors.coral,
                                  foregroundColor: Colors.white,
                                  elevation: 0,
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(14),
                                  ),
                                ),
                                onPressed: placing
                                    ? null
                                    : () => _orderNow(cart),
                                child: placing
                                    ? const SizedBox(
                                        height: 22,
                                        width: 22,
                                        child: CircularProgressIndicator(
                                          color: Colors.white,
                                          strokeWidth: 2.5,
                                        ),
                                      )
                                    : const Text(
                                        'Order Now',
                                        style: TextStyle(
                                          fontSize: 16,
                                          fontWeight: FontWeight.w800,
                                        ),
                                      ),
                              ),
                            ),
                            if (cart.isMultiStore && _multiQuote == null)
                              Padding(
                                padding: const EdgeInsets.only(top: 6),
                                child: Text(
                                  _selected == null
                                      ? 'Select a delivery address'
                                      : (_quoteError ??
                                            'Checking store distance...'),
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w600,
                                    color: _quoteError != null
                                        ? AppColors.danger
                                        : AppColors.subtle,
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
            );
          },
        );
      },
    );
  }

  Widget _couponTile(Map<String, dynamic> c) {
    final applied = _couponCode == c['code']?.toString();
    final meal = c['kind'] == 'meal';
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.fromLTRB(10, 8, 6, 8),
      decoration: BoxDecoration(
        color: applied
            ? AppColors.success.withValues(alpha: 0.08)
            : AppColors.mutedBg,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: applied ? AppColors.success : AppColors.cardBorder,
        ),
      ),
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
              meal ? Icons.fastfood_outlined : Icons.delivery_dining_outlined,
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
                  meal ? '₹200 Food Coupon' : 'Free Delivery Coupon',
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w800,
                    color: AppColors.navy,
                  ),
                ),
                Text(
                  c['code']?.toString() ?? '',
                  style: const TextStyle(
                    fontSize: 11,
                    color: AppColors.subtle,
                    letterSpacing: 1,
                  ),
                ),
              ],
            ),
          ),
          TextButton(
            onPressed: () => setState(
              () => _couponCode = applied ? null : c['code']?.toString(),
            ),
            child: Text(
              applied ? 'Applied ✓' : 'Apply',
              style: TextStyle(
                color: applied ? AppColors.success : AppColors.coral,
                fontWeight: FontWeight.w800,
              ),
            ),
          ),
        ],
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
          MaterialPageRoute(
            builder: (_) => const ScratchCardsScreen(autoOpenLatest: true),
          ),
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
      showAppToast(context, 'Payment pending. Check Orders later.');
      _afterOrder(orderId);
    } catch (_) {
      if (!mounted) return;
      showAppToast(context, 'Online pay failed. Order kept unpaid.');
    }
  }

  Future<void> _payGroupFirst(String url, String ref) async {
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
          final group = await ds.tspGroup(ref);
          if (!mounted) return;
          context.read<CartBloc>().add(CartCleared());
          _afterGroup(group['group_id']?.toString() ?? '');
          return;
        }
        if (state == 'FAILED') break;
      }
      if (!mounted) return;
      showAppToast(context, 'Payment pending. Check Orders later.');
    } catch (_) {
      if (!mounted) return;
      showAppToast(context, 'Online pay failed. Nothing ordered.');
    }
  }

  void _afterGroup(String groupId) {
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(builder: (_) => GroupTrackingScreen(groupId: groupId)),
    );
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
      final mine = cards.firstWhere(
        (c) => c.orderId == orderId,
        orElse: () => cards.first,
      );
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

// ── Shared widgets ───────────────────────────────────────────────────────

Widget _sectionCard({
  required Widget child,
  EdgeInsets padding = const EdgeInsets.all(14),
}) => Container(
  width: double.infinity,
  margin: const EdgeInsets.only(bottom: 12),
  padding: padding,
  decoration: BoxDecoration(
    color: AppColors.white,
    borderRadius: BorderRadius.circular(16),
    border: Border.all(color: AppColors.cardBorder),
    boxShadow: const [
      BoxShadow(color: Color(0x0F000000), blurRadius: 10, offset: Offset(0, 3)),
    ],
  ),
  child: child,
);

Widget _cardTitle(IconData icon, String text) => Row(
  children: [
    Icon(icon, size: 19, color: AppColors.coral),
    const SizedBox(width: 8),
    Text(
      text,
      style: const TextStyle(
        fontSize: 15,
        fontWeight: FontWeight.w800,
        color: AppColors.navy,
      ),
    ),
  ],
);

Widget _billRow(
  String label,
  String value, {
  bool bold = false,
  Color? valueColor,
}) => Padding(
  padding: const EdgeInsets.symmetric(vertical: 4),
  child: Row(
    mainAxisAlignment: MainAxisAlignment.spaceBetween,
    children: [
      Expanded(
        child: Text(
          label,
          style: TextStyle(
            fontSize: bold ? 16 : 14,
            fontWeight: bold ? FontWeight.w800 : FontWeight.w400,
            color: bold ? AppColors.navy : AppColors.subtle,
          ),
        ),
      ),
      Text(
        value,
        style: TextStyle(
          fontSize: bold ? 17 : 14,
          fontWeight: bold ? FontWeight.w900 : FontWeight.w600,
          color: valueColor ?? AppColors.navy,
        ),
      ),
    ],
  ),
);

/// Pill stepper: − 2 +
class _QtyStepper extends StatelessWidget {
  final int qty;
  final VoidCallback onMinus;
  final VoidCallback onPlus;
  const _QtyStepper({
    required this.qty,
    required this.onMinus,
    required this.onPlus,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 34,
      decoration: BoxDecoration(
        color: AppColors.coral.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppColors.coral),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          InkWell(
            onTap: onMinus,
            borderRadius: const BorderRadius.horizontal(
              left: Radius.circular(10),
            ),
            child: const SizedBox(
              width: 32,
              height: 34,
              child: Icon(Icons.remove, size: 18, color: AppColors.coral),
            ),
          ),
          SizedBox(
            width: 22,
            child: Text(
              '$qty',
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w900,
                color: AppColors.coral,
              ),
            ),
          ),
          InkWell(
            onTap: onPlus,
            borderRadius: const BorderRadius.horizontal(
              right: Radius.circular(10),
            ),
            child: const SizedBox(
              width: 32,
              height: 34,
              child: Icon(Icons.add, size: 18, color: AppColors.coral),
            ),
          ),
        ],
      ),
    );
  }
}
