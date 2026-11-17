import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/toast.dart';
import '../../domain/entities/entities.dart';
import '../blocs/cart/cart_bloc.dart';
import '../widgets/dish_rating.dart';
import '../widgets/veg_mark.dart';

class AddToCartButton extends StatelessWidget {
  final MenuItem item;
  final String storeId;
  final String? storeName;
  final String? storeLogo;
  final String? storeType;
  final String? counterId;
  final String? counterName;
  final bool compact;
  const AddToCartButton({
    super.key,
    required this.item,
    required this.storeId,
    this.storeName,
    this.storeLogo,
    this.storeType,
    this.counterId,
    this.counterName,
    this.compact = false,
  });

  void _onTap(BuildContext context) {
    final blocked = cartStoreLimitMessage(
      context.read<CartBloc>().state,
      storeId,
    );
    if (blocked != null) {
      showAppToast(context, blocked);
      return;
    }
    if (item.variants.isEmpty && item.addOns.isEmpty) {
      _add(context, null, null, const []);
      return;
    }
    _openOptions(context);
  }

  void _add(
    BuildContext context,
    String? variantName,
    double? variantPrice,
    List<ItemOption> addons,
  ) {
    context.read<CartBloc>().add(
      CartItemAdded(
        item,
        storeId,
        storeName: storeName,
        storeLogo: storeLogo,
        storeType: storeType,
        variantName: variantName,
        variantPrice: variantPrice,
        addons: addons,
        counterId: counterId,
        counterName: counterName,
      ),
    );
    showAppToast(context, 'Added to cart');
  }

  void _openOptions(BuildContext context) {
    var variantIndex = 0;
    final addonIndexes = <int>{};
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(18)),
      ),
      builder: (sheetContext) => StatefulBuilder(
        builder: (sheetContext, setSheetState) {
          var unit = item.priceAfterDiscount(item.price);
          if (item.variants.isNotEmpty) {
            unit = item.priceAfterDiscount(item.variants[variantIndex].price);
          }
          for (final i in addonIndexes) {
            unit += item.addOns[i].price;
          }
          return SafeArea(
            child: ConstrainedBox(
              constraints: BoxConstraints(
                maxHeight: MediaQuery.of(context).size.height * 0.72,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 16, 20, 8),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            VegMark(isVeg: item.isVeg, size: 16),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                item.name,
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 17,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.navy,
                                ),
                              ),
                            ),
                          ],
                        ),
                        if (item.rating != null) ...[
                          const SizedBox(height: 4),
                          DishRating(
                            rating: item.rating,
                            count: item.ratingCount,
                          ),
                        ],
                      ],
                    ),
                  ),
                  Flexible(
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.symmetric(horizontal: 20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          if (item.variants.isNotEmpty) ...[
                            const Text(
                              'Size',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: AppColors.subtle,
                              ),
                            ),
                            const SizedBox(height: 4),
                            for (var i = 0; i < item.variants.length; i++)
                              _OptionRow(
                                label: item.variants[i].name,
                                price: item.variants[i].price,
                                selected: variantIndex == i,
                                box: false,
                                discountedPrice: item.priceAfterDiscount(
                                  item.variants[i].price,
                                ),
                                onTap: () =>
                                    setSheetState(() => variantIndex = i),
                              ),
                          ],
                          if (item.addOns.isNotEmpty) ...[
                            const SizedBox(height: 10),
                            const Text(
                              'Extras',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: AppColors.subtle,
                              ),
                            ),
                            const SizedBox(height: 4),
                            for (var i = 0; i < item.addOns.length; i++)
                              _OptionRow(
                                label: item.addOns[i].name,
                                price: item.addOns[i].price,
                                discountedPrice: item.addOns[i].price,
                                selected: addonIndexes.contains(i),
                                box: true,
                                onTap: () => setSheetState(() {
                                  if (!addonIndexes.add(i)) {
                                    addonIndexes.remove(i);
                                  }
                                }),
                              ),
                          ],
                          const SizedBox(height: 12),
                        ],
                      ),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 4, 20, 16),
                    child: SizedBox(
                      width: double.infinity,
                      child: ElevatedButton(
                        onPressed: () {
                          final variantName = item.variants.isEmpty
                              ? null
                              : item.variants[variantIndex].name;
                          final variantPrice = item.variants.isEmpty
                              ? null
                              : item.variants[variantIndex].price;
                          final addons = addonIndexes
                              .map((i) => item.addOns[i])
                              .toList();
                          Navigator.of(sheetContext).pop();
                          _add(context, variantName, variantPrice, addons);
                        },
                        child: Text('Add · Rs.${unit.toStringAsFixed(0)}'),
                      ),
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

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: () => _onTap(context),
      child: compact
          ? Container(
              width: 26,
              height: 26,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: AppColors.coral,
                borderRadius: BorderRadius.circular(8),
              ),
              child: const Icon(Icons.add, size: 17, color: Colors.white),
            )
          : Container(
              height: 28,
              padding: const EdgeInsets.symmetric(horizontal: 12),
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: AppColors.coral,
                borderRadius: BorderRadius.circular(8),
              ),
              child: const Text(
                'ADD',
                style: TextStyle(
                  color: Colors.white,
                  fontSize: 12,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 0.4,
                ),
              ),
            ),
    );
  }
}

class _OptionRow extends StatelessWidget {
  final String label;
  final double price;
  final double discountedPrice;
  final bool selected;
  final bool box;
  final VoidCallback onTap;
  const _OptionRow({
    required this.label,
    required this.price,
    required this.discountedPrice,
    required this.selected,
    required this.box,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final discounted = discountedPrice < price;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(8),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 7),
        child: Row(
          children: [
            Icon(
              box
                  ? (selected ? Icons.check_box : Icons.check_box_outline_blank)
                  : (selected
                        ? Icons.radio_button_checked
                        : Icons.radio_button_unchecked),
              size: 20,
              color: selected ? AppColors.coral : AppColors.subtle,
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                label,
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                  color: AppColors.navy,
                ),
              ),
            ),
            if (discounted)
              Text(
                'Rs. ${price.toStringAsFixed(0)}',
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.subtle,
                  decoration: TextDecoration.lineThrough,
                ),
              ),
            if (discounted) const SizedBox(width: 6),
            Text(
              'Rs. ${discountedPrice.toStringAsFixed(0)}',
              style: const TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w700,
                color: AppColors.navy,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
