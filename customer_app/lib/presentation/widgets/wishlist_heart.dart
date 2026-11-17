import 'package:flutter/material.dart';
import '../../core/widgets/toast.dart';

import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../blocs/wishlist/wishlist_store.dart';

/// Overlay heart for dish photo corners. Saves without opening the item.
class WishlistHeart extends StatelessWidget {
  final String itemId;
  final double size;
  const WishlistHeart({super.key, required this.itemId, this.size = 20});

  Future<void> _toggle(BuildContext context) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      final saved = await sl<WishlistStore>().toggleItem(itemId);
      showAppToast(context, saved ? 'Added to wishlist' : 'Removed from wishlist');
    } catch (_) {
      showAppToast(context, 'Could not update wishlist');
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: sl<WishlistStore>(),
      builder: (context, _) {
        final saved = sl<WishlistStore>().isItemSaved(itemId);
        return GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: () => _toggle(context),
          child: Padding(
            padding: const EdgeInsets.all(4),
            child: Icon(
              saved ? Icons.favorite : Icons.favorite_border,
              color: saved ? AppColors.coral : Colors.white,
              size: size,
              shadows: const [Shadow(color: Colors.black38, blurRadius: 6)],
            ),
          ),
        );
      },
    );
  }
}
