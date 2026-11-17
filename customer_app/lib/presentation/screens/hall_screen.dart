import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/config/veg_preference.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/app_image.dart';
import '../../data/datasources/remote_datasources.dart';
import '../../data/models/models.dart';
import '../../domain/entities/entities.dart' as e;
import '../blocs/cart/cart_bloc.dart';
import 'cart_screen.dart';
import 'cart_fly.dart';
import 'store_screen.dart';
import '../widgets/dish_rating.dart';
import '../widgets/peach_ui.dart';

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
  isVeg: m.isVeg,
  rating: m.rating,
  ratingCount: m.ratingCount,
  isCombo: m.isCombo,
  freeDelivery: m.freeDelivery,
  discountPercent: m.discountPercent,
  offerType: m.offerType,
  bogoBuyX: m.bogoBuyX,
  bogoGetY: m.bogoGetY,
  variants: m.variants
      .map((v) => e.ItemOption(name: v.name, price: v.price))
      .toList(),
  addOns: m.addOns
      .map((a) => e.ItemOption(name: a.name, price: a.price))
      .toList(),
);

/// One food court page: every counter's dishes together, each tagged with
/// its own counter. The cart is one hall order and can mix counters.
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
  String _query = '';
  final _searchCtrl = TextEditingController();
  final _scroll = ScrollController();
  // True once the big title has scrolled away: the app bar then shows the
  // name + address. A notifier so only the title rebuilds.
  final _collapsed = ValueNotifier<bool>(false);
  bool _loading = true;
  String? _error;
  final _cartKey = GlobalKey();
  final _cartBump = ValueNotifier<int>(0);

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() {
      final c = _scroll.hasClients && _scroll.offset > 56;
      if (c != _collapsed.value) _collapsed.value = c;
    });
    _load();
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    _scroll.dispose();
    _collapsed.dispose();
    _cartBump.dispose();
    super.dispose();
  }

  /// App bar title: invisible at first, fades + slides in when the big
  /// title has scrolled up out of view (same as the store screen).
  Widget _appBarTitle() {
    return ValueListenableBuilder<bool>(
      valueListenable: _collapsed,
      builder: (context, collapsed, _) => AnimatedOpacity(
        opacity: collapsed ? 1 : 0,
        duration: const Duration(milliseconds: 200),
        child: AnimatedSlide(
          offset: collapsed ? Offset.zero : const Offset(0, 0.4),
          duration: const Duration(milliseconds: 200),
          curve: Curves.easeOut,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              Text(
                widget.hall.name,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w800,
                  color: AppColors.navy,
                ),
              ),
              if ((widget.hall.address ?? '').isNotEmpty)
                Text(
                  widget.hall.address!,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 10.5,
                    fontWeight: FontWeight.w500,
                    color: AppColors.subtle,
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _barBtn(IconData icon, VoidCallback onTap, {Key? key}) =>
      GestureDetector(
        key: key,
        onTap: onTap,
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
          child: Icon(icon, size: 19, color: AppColors.navy),
        ),
      );

  Future<void> _load() async {
    try {
      final remote = sl<StoreRemoteDataSource>();
      final data = await remote.getHallMenu(widget.hall.id);
      final counters = ((data['counters'] as List?) ?? [])
          .cast<Map<String, dynamic>>();
      final items = ((data['items'] as List?) ?? [])
          .map(
            (j) => _mapItem(MenuItemModel.fromJson(j as Map<String, dynamic>)),
      )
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

  e.Store _cartStore(CartState cart) => widget.hall;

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

  /// Number of (veg-filtered) dishes for a counter and/or category.
  int _countFor({String? counter, String? cat}) => _items
      .where(
        (i) =>
    VegPreference.matches(i.isVeg) &&
        (counter == null || (i.store ?? i.counterId) == counter) &&
        (cat == null || i.category == cat),
  )
      .length;

  Widget _infoChip({IconData? icon, required String text}) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(20),
        boxShadow: const [
          BoxShadow(
            color: Color(0x10000000),
            blurRadius: 8,
            offset: Offset(0, 2),
          ),
        ],
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 13, color: AppColors.navy),
            const SizedBox(width: 4),
          ],
          Text(
            text,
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

  /// Big title header on the peach background. Scrolls away.
  Widget _hallHeader() {
    final hall = widget.hall;
    final cuisines = hall.cuisines.join(', ');
    final chips = <Widget>[
      if (hall.rating != null)
        DishRating(rating: hall.rating, count: hall.ratingCount, size: 12),
      if ((hall.prepEta ?? '').isNotEmpty)
        _infoChip(icon: Icons.schedule, text: hall.prepEta!),
      if (hall.forTwo != null)
        _infoChip(icon: Icons.payments_outlined, text: '₹${hall.forTwo} for two'),
      if (hall.maxOff != null && hall.maxOff! > 0)
        _infoChip(
          icon: Icons.local_offer_outlined,
          text: 'Up to ${hall.maxOff}% OFF',
        ),
    ];
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 4, 16, 4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      hall.name,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 22,
                        height: 1.15,
                        fontWeight: FontWeight.w800,
                        color: AppColors.navy,
                      ),
                    ),
                    if (cuisines.isNotEmpty) ...[
                      const SizedBox(height: 3),
                      Text(
                        cuisines,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w600,
                          color: AppColors.subtle,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Container(
                width: 54,
                height: 54,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: AppColors.white,
                  boxShadow: const [
                    BoxShadow(
                      color: Color(0x14000000),
                      blurRadius: 10,
                      offset: Offset(0, 3),
                    ),
                  ],
                ),
                clipBehavior: Clip.antiAlias,
                child: hall.logo != null && hall.logo!.isNotEmpty
                    ? AppImage(
                  image: hall.logo!,
                  fit: BoxFit.cover,
                  fallbackIcon: Icons.store,
                )
                    : const Icon(Icons.store, color: AppColors.coral),
              ),
            ],
          ),
          if ((hall.address ?? '').isNotEmpty) ...[
            const SizedBox(height: 4),
            Row(
              children: [
                const Icon(
                  Icons.location_on_outlined,
                  size: 13,
                  color: AppColors.subtle,
                ),
                const SizedBox(width: 3),
                Expanded(
                  child: Text(
                    hall.address!,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.subtle,
                    ),
                  ),
                ),
              ],
            ),
          ],
          if (chips.isNotEmpty) ...[
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: chips,
            ),
          ],
        ],
      ),
    );
  }

  Widget _searchField() {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
      child: PillSearchBox(
        child: TextField(
          controller: _searchCtrl,
          onChanged: (v) => setState(() => _query = v.trim().toLowerCase()),
          style: const TextStyle(fontSize: 14, color: AppColors.navy),
          decoration: InputDecoration(
            hintText: 'Search items in this food court...',
            hintStyle: const TextStyle(fontSize: 14, color: AppColors.subtle),
            isDense: true,
            contentPadding: const EdgeInsets.symmetric(vertical: 14),
            border: InputBorder.none,
            enabledBorder: InputBorder.none,
            focusedBorder: InputBorder.none,
            prefixIcon: const Icon(
              Icons.search,
              color: AppColors.subtle,
              size: 22,
            ),
            suffixIcon: _query.isEmpty
                ? null
                : IconButton(
              icon: const Icon(Icons.close),
              onPressed: () {
                _searchCtrl.clear();
                setState(() => _query = '');
              },
            ),
          ),
        ),
      ),
    );
  }

  Widget _counterAvatar(Map<String, dynamic> c) {
    final logo = c['logo']?.toString() ?? '';
    return ClipOval(
      child: SizedBox(
        width: 22,
        height: 22,
        child: logo.isNotEmpty
            ? AppImage(
          image: logo,
          width: 22,
          height: 22,
          fit: BoxFit.cover,
          fallbackIcon: Icons.storefront,
          fallbackSize: 12,
        )
            : const ColoredBox(
          color: AppColors.mutedBg,
          child: Icon(
            Icons.storefront,
            size: 12,
            color: AppColors.coral,
          ),
        ),
      ),
    );
  }

  Widget _countersStrip() {
    return SizedBox(
      height: 44,
      child: ListView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 12),
        children: [
          FilterPill(
            label: 'All',
            count: _countFor(),
            selected: _selectedCounter == null,
            onTap: () => _selectCounter(null),
          ),
          for (final c in _counters)
            FilterPill(
              label: c['name']?.toString() ?? '',
              count: _countFor(counter: c['id']?.toString()),
              selected: _selectedCounter == c['id']?.toString(),
              leading: _counterAvatar(c),
              onTap: () => _selectCounter(c['id']?.toString()),
            ),
        ],
      ),
    );
  }

  Widget _categoryStrip() {
    return SizedBox(
      height: 44,
      child: ListView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 12),
        children: [
          FilterPill(
            label: 'All',
            count: _countFor(counter: _selectedCounter),
            selected: _selectedCat == null,
            onTap: () => setState(() => _selectedCat = null),
          ),
          for (final cat in _cats)
            FilterPill(
              label: cat.name,
              count: _countFor(counter: _selectedCounter, cat: cat.id),
              selected: _selectedCat == cat.id,
              onTap: () => setState(() => _selectedCat = cat.id),
            ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    var shown = _selectedCounter == null
        ? _items
        : _items
        .where((i) => (i.store ?? i.counterId) == _selectedCounter)
        .toList();
    shown = shown.where((i) => VegPreference.matches(i.isVeg)).toList();
    if (_selectedCounter != null && _selectedCat != null) {
      shown = shown.where((i) => i.category == _selectedCat).toList();
    }
    if (_query.isNotEmpty) {
      shown = shown
          .where((i) => i.name.toLowerCase().contains(_query))
          .toList();
    }
    return CartFlyScope(
      targetKey: _cartKey,
      bump: _cartBump,
      child: PeachBackdrop(
        child: Scaffold(
          backgroundColor: Colors.transparent,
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
                child: _barBtn(
                  Icons.arrow_back,
                  () => Navigator.of(context).maybePop(),
                ),
              ),
            ),
            // Empty until the big title scrolls away, then name + address.
            title: _appBarTitle(),
            actions: [
              Padding(
                padding: const EdgeInsets.only(right: 12),
                child: BlocBuilder<CartBloc, CartState>(
                  builder: (context, cart) => Stack(
                    alignment: Alignment.center,
                    children: [
                      CartBounce(
                        bump: _cartBump,
                        child: _barBtn(
                          Icons.shopping_cart_outlined,
                          () => Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) =>
                                  CartScreen(store: _cartStore(cart)),
                            ),
                          ),
                          key: _cartKey,
                        ),
                      ),
                      if (cart.count > 0)
                        Positioned(
                          right: 0,
                          top: 0,
                          child: Container(
                            padding: const EdgeInsets.all(4),
                            decoration: const BoxDecoration(
                              color: AppColors.coral,
                              shape: BoxShape.circle,
                            ),
                            child: Text(
                              '${cart.count}',
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 10,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ],
          ),
          body: _loading
              ? const Center(child: CircularProgressIndicator())
              : _error != null
              ? Center(child: Text(_error!))
              : CustomScrollView(
            controller: _scroll,
            slivers: [
              // Big title header scrolls away (name + address move to
              // the app bar).
              SliverToBoxAdapter(child: _hallHeader()),
              // Search, counters and categories stack and stay pinned.
              SliverPersistentHeader(
                pinned: true,
                delegate: _HallPinnedBar(
                  height: 68,
                  child: Align(
                    alignment: Alignment.center,
                    child: _searchField(),
                  ),
                ),
              ),
              SliverPersistentHeader(
                pinned: true,
                delegate: _HallPinnedBar(
                  height: 44,
                  child: _countersStrip(),
                ),
              ),
              if (_cats.isNotEmpty)
                SliverPersistentHeader(
                  pinned: true,
                  delegate: _HallPinnedBar(
                    height: 44,
                    child: _categoryStrip(),
                  ),
                ),
              if (shown.isEmpty)
                const SliverFillRemaining(
                  hasScrollBody: false,
                  child: Center(
                    child: Text(
                      'No dishes here yet',
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        color: AppColors.navy,
                      ),
                    ),
                  ),
                )
              else
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(12, 8, 12, 24),
                  sliver: SliverGrid(
                    gridDelegate:
                    const SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 2,
                      childAspectRatio: 0.72,
                      crossAxisSpacing: 12,
                      mainAxisSpacing: 12,
                    ),
                    delegate: SliverChildBuilderDelegate((_, i) {
                      final item = shown[i];
                      final counterId =
                          item.store ??
                              item.counterId ??
                              _selectedCounter ??
                              '';
                      return CartFlyOrigin.track(
                        photo: item.image,
                        child: ItemCard(
                          item: item,
                          storeId: widget.hall.id,
                          storeName: widget.hall.name,
                          storeType: 'food_court',
                          counterId: counterId,
                          counterName:
                          item.counterName ?? item.storeName,
                          counterLogo: item.counterLogo,
                        ),
                      );
                    }, childCount: shown.length),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Pinned bar for the search field and the filters. Pinned bars stack:
/// search sticks to the top, counters right below it, then categories.
/// Transparent over the peach gradient; solid once content scrolls under it.
class _HallPinnedBar extends SliverPersistentHeaderDelegate {
  final double height;
  final Widget child;
  const _HallPinnedBar({required this.height, required this.child});

  @override
  Widget build(
      BuildContext context,
      double shrinkOffset,
      bool overlapsContent,
      ) => SizedBox.expand(
    child: Material(
      color: overlapsContent
          ? Theme.of(context).scaffoldBackgroundColor
          : Colors.transparent,
      elevation: overlapsContent ? 3 : 0,
      shadowColor: Colors.black26,
      child: child,
    ),
  );

  @override
  double get maxExtent => height;

  @override
  double get minExtent => height;

  @override
  bool shouldRebuild(covariant _HallPinnedBar old) => true;
}