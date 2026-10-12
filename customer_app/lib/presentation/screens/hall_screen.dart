import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/app_image.dart';
import '../../data/datasources/remote_datasources.dart';
import '../../data/models/models.dart';
import '../../domain/entities/entities.dart' as e;
import '../blocs/cart/cart_bloc.dart';
import 'cart_screen.dart';
import 'item_detail_screen.dart';

e.Store _counterStore(Map<String, dynamic> c) => e.Store(
      id: c['id']?.toString() ?? '',
      name: c['name']?.toString() ?? '',
      storeId: c['store_id']?.toString() ?? '',
      logo: c['logo'] as String?,
      type: c['type']?.toString() ?? 'cafe',
      deliveryFeeEnabled: c['delivery_fee_enabled'] as bool? ?? false,
      deliveryFee: (c['delivery_fee'] as num?)?.toDouble() ?? 0,
      gstEnabled: c['gst_enabled'] as bool? ?? false,
      gstPercent: (c['gst_percent'] as num?)?.toDouble() ?? 0,
      gstInclusive: c['gst_inclusive'] as bool? ?? false,
    );

e.MenuItem _mapItem(MenuItemModel m) => e.MenuItem(
      id: m.id,
      name: m.name,
      description: m.description,
      price: m.price,
      image: m.image,
      category: m.category,
      categoryName: m.categoryName,
      store: m.store,
      storeName: m.storeName,
      storeLogo: m.storeLogo,
      counterId: m.counterId,
      counterName: m.counterName,
      counterLogo: m.counterLogo,
      isAvailable: m.isAvailable,
      isCombo: m.isCombo,
      freeDelivery: m.freeDelivery,
      discountPercent: m.discountPercent,
      offerType: m.offerType,
      bogoBuyX: m.bogoBuyX,
      bogoGetY: m.bogoGetY,
      variants: m.variants.map((v) => e.ItemOption(name: v.name, price: v.price)).toList(),
      addOns: m.addOns.map((a) => e.ItemOption(name: a.name, price: a.price)).toList(),
    );

/// One food court page: every counter's dishes together, each tagged with
/// its own counter. Cart holds one counter at a time (same as stores).
class HallScreen extends StatefulWidget {
  final e.Store hall;
  const HallScreen({super.key, required this.hall});

  @override
  State<HallScreen> createState() => _HallScreenState();
}

class _HallScreenState extends State<HallScreen> {
  List<Map<String, dynamic>> _counters = [];
  List<e.MenuItem> _items = [];
  List<CategoryModel> _cats = [];
  String? _selectedCounter;
  String? _selectedCat;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final remote = sl<StoreRemoteDataSource>();
      final data = await remote.getHallMenu(widget.hall.id);
      final counters = ((data['counters'] as List?) ?? []).cast<Map<String, dynamic>>();
      final items = ((data['items'] as List?) ?? [])
          .map((j) => _mapItem(MenuItemModel.fromJson(j as Map<String, dynamic>)))
          .toList();
      if (!mounted) return;
      setState(() {
        _counters = counters;
        _items = items;
        _selectedCounter = null;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = 'Failed to load menu';
      });
    }
  }

  e.Store _cartStore(CartState cart) {
    if (cart.lines.isNotEmpty) {
      final id = cart.storeId;
      final match = _counters.where((c) => c['id']?.toString() == id);
      if (match.isNotEmpty) return _counterStore(match.first);
    }
    final sel = _counters.where((c) => c['id']?.toString() == _selectedCounter);
    if (sel.isNotEmpty) return _counterStore(sel.first);
    return e.Store(id: widget.hall.id, name: widget.hall.name, storeId: widget.hall.storeId, type: 'cafe');
  }

  Future<void> _selectCounter(String? id) async {
    setState(() {
      _selectedCounter = id;
      _selectedCat = null;
      _cats = [];
    });
    if (id == null) return;
    try {
      final cats = await sl<StoreRemoteDataSource>().getCategories(id);
      if (!mounted) return;
      setState(() => _cats = cats);
    } catch (_) {
      // items still show without categories
    }
  }

  void _add(e.MenuItem item, String counterId) {    if (item.variants.isNotEmpty || item.addOns.isNotEmpty) {
      Navigator.of(context).push(
        MaterialPageRoute(builder: (_) => ItemDetailScreen(item: item, storeId: counterId)),
      );
      return;
    }
    context.read<CartBloc>().add(CartItemAdded(item, counterId));
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Added to cart')));
  }

  @override
  Widget build(BuildContext context) {
    var shown = _selectedCounter == null
        ? _items
        : _items.where((i) => (i.store ?? i.counterId) == _selectedCounter).toList();
    if (_selectedCounter != null && _selectedCat != null) {
      shown = shown.where((i) => i.category == _selectedCat).toList();
    }
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.hall.name),
        actions: [
          BlocBuilder<CartBloc, CartState>(
            builder: (context, cart) => Stack(
              alignment: Alignment.center,
              children: [
                IconButton(
                  icon: const Icon(Icons.shopping_cart),
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => CartScreen(store: _cartStore(cart))),
                  ),
                ),
                if (cart.count > 0)
                  Positioned(
                    right: 6,
                    top: 6,
                    child: Container(
                      padding: const EdgeInsets.all(4),
                      decoration: const BoxDecoration(color: AppColors.coral, shape: BoxShape.circle),
                      child: Text('${cart.count}',
                          style: const TextStyle(color: Colors.white, fontSize: 10)),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(child: Text(_error!))
              : Column(
                  children: [
                    SizedBox(
                      height: 44,
                      child: ListView(
                        scrollDirection: Axis.horizontal,
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                        children: [
                          Padding(
                            padding: const EdgeInsets.only(right: 8),
                            child: ChoiceChip(
                              label: const Text('All'),
                              selected: _selectedCounter == null,
                              onSelected: (_) => _selectCounter(null),
                            ),
                          ),
                          for (final c in _counters)
                            Padding(
                              padding: const EdgeInsets.only(right: 8),
                              child: ChoiceChip(
                                label: Text(c['name']?.toString() ?? ''),
                                selected: _selectedCounter == c['id']?.toString(),
                                onSelected: (_) =>
                                    _selectCounter(c['id']?.toString()),
                              ),
                            ),
                        ],
                      ),
                    ),
                    if (_selectedCounter != null && _cats.isNotEmpty)
                      SizedBox(
                        height: 40,
                        child: ListView(
                          scrollDirection: Axis.horizontal,
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                          children: [
                            Padding(
                              padding: const EdgeInsets.only(right: 8),
                              child: ChoiceChip(
                                label: const Text('All'),
                                selected: _selectedCat == null,
                                onSelected: (_) =>
                                    setState(() => _selectedCat = null),
                              ),
                            ),
                            for (final cat in _cats)
                              Padding(
                                padding: const EdgeInsets.only(right: 8),
                                child: ChoiceChip(
                                  label: Text(cat.name),
                                  selected: _selectedCat == cat.id,
                                  onSelected: (_) => setState(() =>
                                      _selectedCat = cat.id),
                                ),
                              ),
                          ],
                        ),
                      ),
                    Expanded(
                      child: shown.isEmpty
                          ? const Center(child: Text('No dishes here yet'))
                          : GridView.builder(
                              padding: const EdgeInsets.all(12),
                              gridDelegate:
                                  const SliverGridDelegateWithFixedCrossAxisCount(
                                crossAxisCount: 2,
                                mainAxisSpacing: 10,
                                crossAxisSpacing: 10,
                                childAspectRatio: 0.72,
                              ),
                              itemCount: shown.length,
                              itemBuilder: (_, i) {
                                final item = shown[i];
                                final counterId =
                                    (item.store ?? item.counterId ?? _selectedCounter ?? '');
                                return Card(
                                  clipBehavior: Clip.antiAlias,
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Expanded(
                                        child: SizedBox(
                                          width: double.infinity,
                                          child: AppImage(
                                              image: item.image,
                                              fit: BoxFit.cover),
                                        ),
                                      ),
                                      Padding(
                                        padding: const EdgeInsets.all(8),
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            Text(item.name,
                                                maxLines: 1,
                                                overflow: TextOverflow.ellipsis,
                                                style: const TextStyle(
                                                    fontWeight: FontWeight.w600)),
                                            const SizedBox(height: 2),
                                            Row(
                                              children: [
                                                AppImage(
                                                    image: item.counterLogo ??
                                                        item.storeLogo,
                                                    width: 14,
                                                    height: 14),
                                                const SizedBox(width: 4),
                                                Expanded(
                                                  child: Text(
                                                    item.counterName ??
                                                        item.storeName ??
                                                        '',
                                                    maxLines: 1,
                                                    overflow:
                                                        TextOverflow.ellipsis,
                                                    style: const TextStyle(
                                                        fontSize: 11,
                                                        color:
                                                            AppColors.subtle),
                                                  ),
                                                ),
                                              ],
                                            ),
                                            const SizedBox(height: 4),
                                            Row(
                                              mainAxisAlignment:
                                                  MainAxisAlignment.spaceBetween,
                                              children: [
                                                Text(
                                                    'Rs.${item.price.toStringAsFixed(0)}',
                                                    style: const TextStyle(
                                                        fontWeight:
                                                            FontWeight.w700)),
                                                TextButton(
                                                  style: TextButton.styleFrom(
                                                    minimumSize: const Size(48, 28),
                                                    padding:
                                                        const EdgeInsets.symmetric(
                                                            horizontal: 10),
                                                  ),
                                                  onPressed: () =>
                                                      _add(item, counterId),
                                                  child: const Text('Add'),
                                                ),
                                              ],
                                            ),
                                          ],
                                        ),
                                      ),
                                    ],
                                  ),
                                );
                              },
                            ),
                    ),
                  ],
                ),
    );
  }
}
