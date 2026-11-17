import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/toast.dart';
import '../../core/widgets/app_image.dart';
import '../../domain/entities/entities.dart';
import '../blocs/cart/cart_bloc.dart';
import '../blocs/wishlist/wishlist_store.dart';
import 'cart_screen.dart';
import '../widgets/dish_rating.dart';
import '../widgets/veg_mark.dart';

class ItemDetailScreen extends StatefulWidget {
  final MenuItem item;
  final String storeId;
  final String? storeName;
  final String? storeType;
  final String? counterId;
  final String? counterName;
  const ItemDetailScreen({
    super.key,
    required this.item,
    required this.storeId,
    this.storeName,
    this.storeType,
    this.counterId,
    this.counterName,
  });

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

  bool _addToCart() {
    final blocked = cartStoreLimitMessage(
      context.read<CartBloc>().state,
      widget.storeId,
    );
    if (blocked != null) {
      showAppToast(context, blocked);
      return false;
    }
    context.read<CartBloc>().add(
      CartItemAdded(
        item,
        widget.storeId,
        storeName: widget.storeName ?? item.storeName,
        storeType: widget.storeType,
        variantName: _variantName,
        variantPrice: _variantPrice,
        addons: _addons,
        quantity: _quantity,
        counterId: widget.counterId,
        counterName: widget.counterName,
      ),
    );
    return true;
  }

  Store get _cartStore => Store(
    id: widget.storeId,
    name: widget.storeName ?? item.storeName ?? 'Restaurant',
    storeId: '',
    type: widget.storeType ?? 'restaurant',
  );

  Future<void> _toggleFav() async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      final saved = await sl<WishlistStore>().toggleItem(item.id);
      showAppToast(context, saved ? 'Added to wishlist' : 'Removed from wishlist');
    } catch (_) {
      showAppToast(context, 'Could not update wishlist');
    }
  }

  // ---------------------------------------------------------------- UI bits

  Widget _circleBtn({required Widget child, required VoidCallback onTap}) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        width: 40,
        height: 40,
        decoration: BoxDecoration(
          color: AppColors.white,
          shape: BoxShape.circle,
          boxShadow: const [
            BoxShadow(
              color: Color(0x33000000),
              blurRadius: 8,
              offset: Offset(0, 2),
            ),
          ],
        ),
        child: Center(child: child),
      ),
    );
  }

  Widget _header(BuildContext context) {
    final top = MediaQuery.of(context).padding.top;
    final hasImage = item.image != null && item.image!.isNotEmpty;
    return SizedBox(
      height: 270 + top,
      width: double.infinity,
      child: Stack(
        fit: StackFit.expand,
        children: [
          hasImage
              ? AppImage(
            image: item.image!,
            width: double.infinity,
            fit: BoxFit.cover,
            fallbackSize: 80,
          )
              : Container(
            color: AppColors.mutedBg,
            child: const Icon(
              Icons.fastfood,
              color: AppColors.coral,
              size: 80,
            ),
          ),
          // Soft fade at the top so the round buttons always show.
          Positioned(
            left: 0,
            right: 0,
            top: 0,
            height: 90 + top,
            child: IgnorePointer(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [
                      Colors.black.withValues(alpha: 0.35),
                      Colors.transparent,
                    ],
                  ),
                ),
              ),
            ),
          ),
          Positioned(
            left: 16,
            top: top + 8,
            child: _circleBtn(
              onTap: () => Navigator.of(context).pop(),
              child: const Icon(
                Icons.arrow_back,
                color: AppColors.navy,
                size: 22,
              ),
            ),
          ),
          Positioned(
            right: 16,
            top: top + 8,
            child: ListenableBuilder(
              listenable: sl<WishlistStore>(),
              builder: (context, _) {
                final saved = sl<WishlistStore>().isItemSaved(item.id);
                return _circleBtn(
                  onTap: _toggleFav,
                  child: Icon(
                    saved ? Icons.favorite : Icons.favorite_border,
                    color: saved ? AppColors.coral : AppColors.navy,
                    size: 21,
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  Widget _pill(
      String text, {
        IconData? icon,
        Color color = AppColors.navy,
        Color? bg,
        bool solid = false,
      }) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: solid ? color : (bg ?? color.withValues(alpha: 0.10)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 13, color: solid ? Colors.white : color),
            const SizedBox(width: 4),
          ],
          Text(
            text,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w700,
              color: solid ? Colors.white : color,
            ),
          ),
        ],
      ),
    );
  }

  Widget _section(String title, {String? hint, required Widget child}) {
    return Padding(
      padding: const EdgeInsets.only(top: 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text(
                title,
                style: const TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w800,
                  color: AppColors.navy,
                ),
              ),
              if (hint != null) ...[
                const SizedBox(width: 8),
                Text(
                  hint,
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: AppColors.subtle,
                  ),
                ),
              ],
            ],
          ),
          const SizedBox(height: 10),
          Container(
            decoration: BoxDecoration(
              color: AppColors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.cardBorder),
            ),
            clipBehavior: Clip.antiAlias,
            child: child,
          ),
        ],
      ),
    );
  }

  Widget _qtyStepper() {
    Widget btn(IconData icon, VoidCallback? onTap) => GestureDetector(
      onTap: onTap,
      behavior: HitTestBehavior.opaque,
      child: SizedBox(
        width: 40,
        height: 40,
        child: Icon(
          icon,
          size: 20,
          color: onTap == null ? AppColors.subtle : AppColors.coral,
        ),
      ),
    );
    return Container(
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.coral, width: 1.2),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          btn(Icons.remove, _quantity > 1 ? () => setState(() => _quantity--) : null),
          SizedBox(
            width: 28,
            child: Text(
              '$_quantity',
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w800,
                color: AppColors.coral,
              ),
            ),
          ),
          btn(Icons.add, () => setState(() => _quantity++)),
        ],
      ),
    );
  }

  Widget _bottomBar() {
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
              Expanded(
                child: SizedBox(
                  height: 50,
                  child: OutlinedButton(
                    style: OutlinedButton.styleFrom(
                      side: const BorderSide(color: AppColors.coral, width: 1.3),
                      foregroundColor: AppColors.coral,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14),
                      ),
                    ),
                    onPressed: () {
                      if (!_addToCart()) return;
                      showAppToast(context, '${item.name} added to cart');
                      Navigator.of(context).pop();
                    },
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Text(
                        'Add · Rs.${_total.toStringAsFixed(0)}',
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: SizedBox(
                  height: 50,
                  child: ElevatedButton(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.coral,
                      foregroundColor: Colors.white,
                      elevation: 0,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14),
                      ),
                    ),
                    onPressed: () {
                      if (!_addToCart()) return;
                      Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => CartScreen(store: _cartStore),
                        ),
                      );
                    },
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Text(
                        'Order Now · Rs.${_total.toStringAsFixed(0)}',
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final divider = const Divider(height: 1, color: Color(0xFFE9EBEE));
    return Scaffold(
      body: Column(
        children: [
          Expanded(
            child: SingleChildScrollView(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  _header(context),
                  // Content sheet slides slightly over the photo.
                  Transform.translate(
                    offset: const Offset(0, -22),
                    child: Container(
                      padding: const EdgeInsets.fromLTRB(20, 20, 20, 8),
                      decoration: const BoxDecoration(
                        color: AppColors.white,
                        borderRadius: BorderRadius.vertical(
                          top: Radius.circular(24),
                        ),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Padding(
                                padding: const EdgeInsets.only(top: 4),
                                child: VegMark(isVeg: item.isVeg, size: 18),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Text(
                                  item.name,
                                  style: const TextStyle(
                                    fontSize: 21,
                                    height: 1.2,
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.navy,
                                  ),
                                ),
                              ),
                            ],
                          ),
                          if (item.storeName != null &&
                              item.storeName!.isNotEmpty) ...[
                            const SizedBox(height: 6),
                            Row(
                              children: [
                                const Icon(
                                  Icons.store_outlined,
                                  size: 15,
                                  color: AppColors.subtle,
                                ),
                                const SizedBox(width: 5),
                                Expanded(
                                  child: Text(
                                    item.storeName!,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      color: AppColors.subtle,
                                      fontWeight: FontWeight.w600,
                                      fontSize: 13,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ],
                          const SizedBox(height: 12),
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.center,
                            children: [
                              Text(
                                'Rs. ${item.effectivePrice.toStringAsFixed(0)}',
                                style: const TextStyle(
                                  fontSize: 22,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.navy,
                                ),
                              ),
                              if (item.hasOffer) ...[
                                const SizedBox(width: 8),
                                Text(
                                  'Rs. ${item.price.toStringAsFixed(0)}',
                                  style: const TextStyle(
                                    fontSize: 14,
                                    color: AppColors.subtle,
                                    decoration: TextDecoration.lineThrough,
                                  ),
                                ),
                              ],
                              if (item.discountPercent > 0) ...[
                                const SizedBox(width: 10),
                                _pill(
                                  '${item.discountPercent.toStringAsFixed(0)}% OFF',
                                  color: AppColors.coral,
                                  solid: true,
                                ),
                              ],
                            ],
                          ),
                          if (item.rating != null ||
                              item.freeDelivery ||
                              item.hasBogo) ...[
                            const SizedBox(height: 12),
                            Wrap(
                              spacing: 8,
                              runSpacing: 8,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              children: [
                                if (item.rating != null)
                                  DishRating(
                                    rating: item.rating,
                                    count: item.ratingCount,
                                    size: 13,
                                  ),
                                if (item.freeDelivery)
                                  _pill(
                                    'Free delivery',
                                    icon: Icons.delivery_dining_outlined,
                                    color: AppColors.success,
                                  ),
                                if (item.hasBogo)
                                  _pill(
                                    item.bogoLabel,
                                    icon: Icons.local_offer_outlined,
                                    color: AppColors.navy,
                                  ),
                              ],
                            ),
                          ],
                          if (item.hasBogo) ...[
                            const SizedBox(height: 6),
                            const Text(
                              'Free item is added automatically in cart',
                              style: TextStyle(
                                color: AppColors.subtle,
                                fontSize: 12,
                              ),
                            ),
                          ],
                          if (item.description != null &&
                              item.description!.isNotEmpty) ...[
                            const SizedBox(height: 18),
                            divider,
                            const SizedBox(height: 16),
                            const Text(
                              'About this dish',
                              style: TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w800,
                                color: AppColors.navy,
                              ),
                            ),
                            const SizedBox(height: 6),
                            Text(
                              item.description!,
                              style: const TextStyle(
                                color: AppColors.subtle,
                                fontSize: 13.5,
                                height: 1.5,
                              ),
                            ),
                          ],
                          if (item.variants.isNotEmpty)
                            _section(
                              'Choose size',
                              hint: 'Required',
                              child: RadioGroup<int>(
                                groupValue: _variantIndex,
                                onChanged: (val) =>
                                    setState(() => _variantIndex = val ?? 0),
                                child: Column(
                                  children: List.generate(item.variants.length, (
                                      i,
                                      ) {
                                    final v = item.variants[i];
                                    final vp = item.priceAfterDiscount(v.price);
                                    final discounted = vp < v.price;
                                    return Column(
                                      children: [
                                        if (i > 0) divider,
                                        RadioListTile<int>(
                                          value: i,
                                          title: Text(
                                            v.name,
                                            style: const TextStyle(
                                              fontSize: 14,
                                              fontWeight: FontWeight.w600,
                                              color: AppColors.navy,
                                            ),
                                          ),
                                          secondary: discounted
                                              ? Row(
                                            mainAxisSize:
                                            MainAxisSize.min,
                                            children: [
                                              Text(
                                                'Rs. ${v.price.toStringAsFixed(0)}',
                                                style: const TextStyle(
                                                  fontSize: 12,
                                                  color:
                                                  AppColors.subtle,
                                                  decoration:
                                                  TextDecoration
                                                      .lineThrough,
                                                ),
                                              ),
                                              const SizedBox(width: 6),
                                              Text(
                                                'Rs. ${vp.toStringAsFixed(0)}',
                                                style: const TextStyle(
                                                  fontSize: 13.5,
                                                  fontWeight:
                                                  FontWeight.w700,
                                                ),
                                              ),
                                            ],
                                          )
                                              : Text(
                                            'Rs. ${v.price.toStringAsFixed(0)}',
                                            style: const TextStyle(
                                              fontSize: 13.5,
                                              fontWeight: FontWeight.w700,
                                            ),
                                          ),
                                          activeColor: AppColors.coral,
                                          dense: true,
                                          contentPadding:
                                          const EdgeInsets.symmetric(
                                            horizontal: 12,
                                          ),
                                        ),
                                      ],
                                    );
                                  }),
                                ),
                              ),
                            ),
                          if (item.addOns.isNotEmpty)
                            _section(
                              'Add extras',
                              hint: 'Optional',
                              child: Column(
                                children: List.generate(item.addOns.length, (i) {
                                  final a = item.addOns[i];
                                  return Column(
                                    children: [
                                      if (i > 0) divider,
                                      CheckboxListTile(
                                        value: _addonIndexes.contains(i),
                                        onChanged: (val) => setState(() {
                                          if (val == true) {
                                            _addonIndexes.add(i);
                                          } else {
                                            _addonIndexes.remove(i);
                                          }
                                        }),
                                        title: Text(
                                          a.name,
                                          style: const TextStyle(
                                            fontSize: 14,
                                            fontWeight: FontWeight.w600,
                                            color: AppColors.navy,
                                          ),
                                        ),
                                        secondary: Text(
                                          '+ Rs. ${a.price.toStringAsFixed(0)}',
                                          style: const TextStyle(
                                            fontSize: 13.5,
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                        activeColor: AppColors.coral,
                                        dense: true,
                                        contentPadding:
                                        const EdgeInsets.symmetric(
                                          horizontal: 12,
                                        ),
                                      ),
                                    ],
                                  );
                                }),
                              ),
                            ),
                          const SizedBox(height: 20),
                          Container(
                            padding: const EdgeInsets.fromLTRB(16, 10, 10, 10),
                            decoration: BoxDecoration(
                              color: AppColors.white,
                              borderRadius: BorderRadius.circular(16),
                              border: Border.all(color: AppColors.cardBorder),
                            ),
                            child: Row(
                              children: [
                                const Expanded(
                                  child: Text(
                                    'Quantity',
                                    style: TextStyle(
                                      fontSize: 15,
                                      fontWeight: FontWeight.w800,
                                      color: AppColors.navy,
                                    ),
                                  ),
                                ),
                                _qtyStepper(),
                              ],
                            ),
                          ),
                          const SizedBox(height: 16),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
          _bottomBar(),
        ],
      ),
    );
  }
}