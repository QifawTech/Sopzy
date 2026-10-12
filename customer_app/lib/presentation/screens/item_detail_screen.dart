import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/app_image.dart';
import '../../domain/entities/entities.dart';
import '../blocs/cart/cart_bloc.dart';
import 'cart_screen.dart';

class ItemDetailScreen extends StatefulWidget {
  final MenuItem item;
  final String storeId;
  const ItemDetailScreen({super.key, required this.item, required this.storeId});

  @override
  State<ItemDetailScreen> createState() => _ItemDetailScreenState();
}

class _ItemDetailScreenState extends State<ItemDetailScreen> {
  int _variantIndex = 0;
  final Set<int> _addonIndexes = {};
  int _quantity = 1;

  MenuItem get item => widget.item;

  double get _unitPrice {
    var price = item.priceAfterDiscount(item.price);
    if (item.variants.isNotEmpty) {
      price = item.priceAfterDiscount(item.variants[_variantIndex].price);
    }
    for (final i in _addonIndexes) {
      price += item.addOns[i].price;
    }
    return price;
  }

  double get _total => _unitPrice * _quantity;

  String? get _variantName =>
      item.variants.isEmpty ? null : item.variants[_variantIndex].name;

  double? get _variantPrice =>
      item.variants.isEmpty ? null : item.variants[_variantIndex].price;

  List<ItemOption> get _addons =>
      _addonIndexes.map((i) => item.addOns[i]).toList();

  void _addToCart() {
    context.read<CartBloc>().add(CartItemAdded(
          item,
          widget.storeId,
          variantName: _variantName,
          variantPrice: _variantPrice,
          addons: _addons,
          quantity: _quantity,
        ));
  }

  Store get _cartStore => Store(
        id: widget.storeId,
        name: item.storeName ?? 'Restaurant',
        storeId: '',
        type: 'restaurant',
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Item Details')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              height: 220,
              decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(16)),
              child: item.image != null && item.image!.isNotEmpty
                  ? ClipRRect(borderRadius: BorderRadius.circular(16), child: AppImage(image: item.image!, fit: BoxFit.cover, fallbackSize: 80))
                  : const Icon(Icons.fastfood, color: AppColors.coral, size: 80),
            ),
            const SizedBox(height: 20),
            Text(item.name, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.bold, color: AppColors.navy)),
            const SizedBox(height: 8),
            Row(
              children: [
                if (item.hasOffer) ...[
                  Text('Rs. ${item.price.toStringAsFixed(0)}',
                      style: const TextStyle(
                          fontSize: 16, color: AppColors.subtle, decoration: TextDecoration.lineThrough)),
                  const SizedBox(width: 8),
                ],
                Text('Rs. ${item.effectivePrice.toStringAsFixed(0)}',
                    style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700, color: AppColors.coral)),
                if (item.discountPercent > 0) ...[
                  const SizedBox(width: 8),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(color: AppColors.coral, borderRadius: BorderRadius.circular(20)),
                    child: Text('${item.discountPercent.toStringAsFixed(0)}% OFF',
                        style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w800)),
                  ),
                ],
              ],
            ),
            if (item.freeDelivery) ...[
              const SizedBox(height: 6),
              const Row(
                children: [
                  Icon(Icons.delivery_dining_outlined, size: 14, color: AppColors.success),
                  SizedBox(width: 4),
                  Text('Free delivery on this item',
                      style: TextStyle(color: AppColors.success, fontSize: 13, fontWeight: FontWeight.w600)),
                ],
              ),
            ],
            if (item.hasBogo) ...[
              const SizedBox(height: 6),
              Row(
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(color: AppColors.navy, borderRadius: BorderRadius.circular(20)),
                    child: Text(item.bogoLabel,
                        style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w800)),
                  ),
                  const SizedBox(width: 8),
                  const Expanded(
                    child: Text('Free added automatically in cart',
                        style: TextStyle(color: AppColors.subtle, fontSize: 12)),
                  ),
                ],
              ),
            ],
            if (item.storeName != null && item.storeName!.isNotEmpty) ...[
              const SizedBox(height: 6),
              Row(
                children: [
                  const Icon(Icons.store_outlined, size: 14, color: AppColors.subtle),
                  const SizedBox(width: 4),
                  Expanded(child: Text(item.storeName!, style: const TextStyle(color: AppColors.subtle, fontSize: 13))),
                ],
              ),
            ],
            if (item.description != null && item.description!.isNotEmpty) ...[
              const SizedBox(height: 16),
              const Text('Description', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.navy)),
              const SizedBox(height: 6),
              Text(item.description!, style: const TextStyle(color: AppColors.subtle, fontSize: 14, height: 1.5)),
            ],
            if (item.variants.isNotEmpty) ...[
              const SizedBox(height: 16),
              const Text('Size', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.navy)),
              const SizedBox(height: 6),
              RadioGroup<int>(
                groupValue: _variantIndex,
                onChanged: (val) => setState(() => _variantIndex = val ?? 0),
                child: Column(
                  children: List.generate(item.variants.length, (i) {
                    final v = item.variants[i];
                    final vp = item.priceAfterDiscount(v.price);
                    final discounted = vp < v.price;
                    return RadioListTile<int>(
                      value: i,
                      title: Text(v.name),
                      secondary: discounted
                          ? Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text('Rs. ${v.price.toStringAsFixed(0)}',
                                    style: const TextStyle(
                                        color: AppColors.subtle,
                                        decoration: TextDecoration.lineThrough)),
                                const SizedBox(width: 6),
                                Text('Rs. ${vp.toStringAsFixed(0)}',
                                    style: const TextStyle(fontWeight: FontWeight.w600)),
                              ],
                            )
                          : Text('Rs. ${v.price.toStringAsFixed(0)}',
                              style: const TextStyle(fontWeight: FontWeight.w600)),
                      activeColor: AppColors.coral,
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                    );
                  }),
                ),
              ),
            ],
            if (item.addOns.isNotEmpty) ...[
              const SizedBox(height: 16),
              const Text('Extras', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.navy)),
              const SizedBox(height: 6),
              ...List.generate(item.addOns.length, (i) {
                final a = item.addOns[i];
                return CheckboxListTile(
                  value: _addonIndexes.contains(i),
                  onChanged: (val) => setState(() {
                    if (val == true) {
                      _addonIndexes.add(i);
                    } else {
                      _addonIndexes.remove(i);
                    }
                  }),
                  title: Text(a.name),
                  secondary: Text('+ Rs. ${a.price.toStringAsFixed(0)}',
                      style: const TextStyle(fontWeight: FontWeight.w600)),
                  activeColor: AppColors.coral,
                  dense: true,
                  contentPadding: EdgeInsets.zero,
                );
              }),
            ],
            const SizedBox(height: 16),
            Row(
              children: [
                const Text('Quantity', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.navy)),
                const Spacer(),
                IconButton(
                  icon: const Icon(Icons.remove_circle_outline, color: AppColors.coral),
                  onPressed: _quantity > 1 ? () => setState(() => _quantity--) : null,
                ),
                Text('$_quantity', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                IconButton(
                  icon: const Icon(Icons.add_circle_outline, color: AppColors.coral),
                  onPressed: () => setState(() => _quantity++),
                ),
              ],
            ),
            const SizedBox(height: 24),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    style: OutlinedButton.styleFrom(
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      side: const BorderSide(color: AppColors.coral),
                      foregroundColor: AppColors.coral,
                    ),
                    onPressed: () {
                      _addToCart();
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(content: Text('${item.name} added to cart')),
                      );
                      Navigator.of(context).pop();
                    },
                    child: Text('Add · Rs.${_total.toStringAsFixed(0)}'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: ElevatedButton(
                    onPressed: () {
                      _addToCart();
                      Navigator.of(context).push(
                        MaterialPageRoute(builder: (_) => CartScreen(store: _cartStore)),
                      );
                    },
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 4),
                      child: Text('Order Now · Rs.${_total.toStringAsFixed(0)}'),
                    ),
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
