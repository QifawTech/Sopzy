import 'package:flutter/material.dart';
import '../../core/widgets/toast.dart';

import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/app_image.dart';
import '../../domain/entities/entities.dart';
import '../blocs/wishlist/wishlist_store.dart';
import '../screens/item_detail_screen.dart';
import 'add_to_cart_button.dart';
import 'rating_badge.dart';
import 'veg_mark.dart';

/// Grid card for saved dishes: wishlist Items tab and My Top Orders.
/// Same shape as the store menu grid: photo, tags, heart, ADD button.
class SavedDishCard extends StatelessWidget {
  final MenuItem item;
  final String? badge;
  final bool showHeart;
  const SavedDishCard(
      {super.key, required this.item, this.badge, this.showHeart = true});

  String get _storeId => item.store ?? item.counterId ?? '';

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: () {
        if (_storeId.isEmpty) return;
        Navigator.of(context).push(
          MaterialPageRoute(
              builder: (_) => ItemDetailScreen(item: item, storeId: _storeId)),
        );
      },
      child: Container(
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.cardBorder),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Stack(
                fit: StackFit.expand,
                children: [
                  ClipRRect(
                    borderRadius: const BorderRadius.vertical(
                        top: Radius.circular(12)),
                    child: item.image != null && item.image!.isNotEmpty
                        ? AppImage(
                            image: item.image!,
                            width: double.infinity,
                            fit: BoxFit.cover,
                            fallbackIcon: Icons.fastfood)
                        : Container(
                            color: AppColors.mutedBg,
                            child: const Icon(Icons.fastfood,
                                color: AppColors.coral, size: 32),
                          ),
                  ),
                  if (badge != null)
                    Positioned(
                      left: 8,
                      top: 8,
                      child: _Tag(text: badge!, color: AppColors.coral),
                    ),
                  if (item.rating != null || item.discountPercent > 0)
                    Positioned(
                      left: 8,
                      bottom: 8,
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          if (item.rating != null)
                            RatingBadge(rating: item.rating!),
                          if (item.rating != null && item.discountPercent > 0)
                            const SizedBox(width: 4),
                          if (item.discountPercent > 0)
                            _Tag(
                                text:
                                    '${item.discountPercent.toStringAsFixed(0)}% OFF',
                                color: AppColors.navy),
                        ],
                      ),
                    ),
                  if (showHeart)
                    Positioned(
                      right: 6,
                      top: 6,
                      child: ListenableBuilder(
                        listenable: sl<WishlistStore>(),
                        builder: (context, _) {
                          final saved =
                              sl<WishlistStore>().isItemSaved(item.id);
                          return GestureDetector(
                            behavior: HitTestBehavior.opaque,
                            onTap: () => _toggleHeart(context, saved),
                            child: Padding(
                              padding: const EdgeInsets.all(4),
                              child: Icon(
                                saved
                                    ? Icons.favorite
                                    : Icons.favorite_border,
                                color: saved ? AppColors.coral : Colors.white,
                                size: 22,
                                shadows: const [
                                  Shadow(color: Colors.black38, blurRadius: 6)
                                ],
                              ),
                            ),
                          );
                        },
                      ),
                    ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      VegMark(isVeg: item.isVeg, size: 14),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(item.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w600,
                                color: AppColors.navy)),
                      ),
                    ],
                  ),
                  if ((item.storeName ?? '').isNotEmpty) ...[
                    const SizedBox(height: 2),
                    Row(
                      children: [
                        if ((item.storeLogo ?? '').isNotEmpty)
                          ClipOval(
                            child: AppImage(
                              image: item.storeLogo,
                              width: 16,
                              height: 16,
                              fit: BoxFit.cover,
                              fallbackIcon: Icons.store,
                              fallbackSize: 10,
                            ),
                          ),
                        if ((item.storeLogo ?? '').isNotEmpty)
                          const SizedBox(width: 4),
                        Expanded(
                          child: Text(item.storeName!,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                  fontSize: 11, color: AppColors.subtle)),
                        ),
                      ],
                    ),
                  ],
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      Expanded(
                        child: FittedBox(
                          fit: BoxFit.scaleDown,
                          alignment: Alignment.centerLeft,
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              if (item.hasOffer) ...[
                                Text('Rs. ${item.price.toStringAsFixed(0)}',
                                    style: const TextStyle(
                                        fontSize: 12,
                                        color: AppColors.subtle,
                                        decoration:
                                            TextDecoration.lineThrough)),
                                const SizedBox(width: 6),
                              ],
                              Text(
                                  'Rs. ${item.effectivePrice.toStringAsFixed(0)}',
                                  style: const TextStyle(
                                      fontSize: 14,
                                      color: AppColors.coral,
                                      fontWeight: FontWeight.w700)),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      if (_storeId.isNotEmpty)
                        AddToCartButton(
                            item: item, storeId: _storeId, compact: true),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _toggleHeart(BuildContext context, bool saved) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      final nowSaved = await sl<WishlistStore>().toggleItem(item.id);
      showAppToast(context, nowSaved ? 'Added to wishlist' : 'Removed from wishlist');
    } catch (_) {
      showAppToast(context, 'Could not update wishlist');
    }
  }
}

class _Tag extends StatelessWidget {
  final String text;
  final Color color;
  const _Tag({required this.text, required this.color});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(6),
      ),
      child: Text(text,
          style: const TextStyle(
              color: Colors.white,
              fontSize: 10,
              fontWeight: FontWeight.w800)),
    );
  }
}
