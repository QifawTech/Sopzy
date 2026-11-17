import 'dart:async';
import '../../core/widgets/toast.dart';

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/config/veg_preference.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/app_image.dart';
import '../../data/datasources/remote_datasources.dart';
import '../../data/models/models.dart';
import '../../domain/entities/entities.dart';
import '../blocs/cart/cart_bloc.dart';
import '../blocs/store/store_bloc.dart';
import '../widgets/voice_agent_launcher.dart';
import '../blocs/wishlist/wishlist_store.dart';
import 'cart_screen.dart';
import 'cart_fly.dart';
import 'item_detail_screen.dart';
import '../widgets/add_to_cart_button.dart';
import '../widgets/dish_rating.dart';
import '../widgets/peach_ui.dart';
import '../widgets/rating_badge.dart';
import '../widgets/veg_mark.dart';
import '../widgets/wishlist_heart.dart';

class StoreScreen extends StatelessWidget {
  final Store store;
  const StoreScreen({super.key, required this.store});

  @override
  Widget build(BuildContext context) {
    return BlocProvider(
      create: (_) => sl<StoreBloc>()..add(StoreLoadRequested(store.id)),
      child: _StoreView(store: store),
    );
  }
}

/// Pinned bar for the search field and the category filters.
/// Pinned bars stack: search sticks to the top, filters stick right below it.
/// Transparent over the peach gradient; solid once content scrolls under it.
class _PinnedBar extends SliverPersistentHeaderDelegate {
  final double height;
  final Widget child;
  const _PinnedBar({required this.height, required this.child});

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
  bool shouldRebuild(covariant _PinnedBar old) => true;
}

class _StoreView extends StatefulWidget {
  final Store store;
  const _StoreView({required this.store});

  @override
  State<_StoreView> createState() => _StoreViewState();
}

class _StoreViewState extends State<_StoreView> {
  final _searchCtrl = TextEditingController();
  final _scroll = ScrollController();
  // True once the big title has scrolled away: the app bar then shows
  // the store name + address. A notifier so only the title rebuilds.
  final _collapsed = ValueNotifier<bool>(false);
  Timer? _debounce;
  final _cartKey = GlobalKey();
  final _cartBump = ValueNotifier<int>(0);

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() {
      final c = _scroll.hasClients && _scroll.offset > 56;
      if (c != _collapsed.value) _collapsed.value = c;
    });
  }

  Future<void> _toggleFav(bool saved) async {
    try {
      final nowSaved = await sl<WishlistStore>().toggleStore(widget.store.id);
      if (!mounted) return;
      showAppToast(
        context,
        nowSaved ? 'Added to wishlist' : 'Removed from wishlist',
      );
    } catch (_) {
      if (!mounted) return;
      showAppToast(context, 'Could not update wishlist');
    }
  }

  void _onSearchChanged(String value) {
    // Wait 400ms after typing stops. Same as home search.
    // Stops 1 API call per letter and list flashing.
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), () {
      if (mounted) context.read<StoreBloc>().add(StoreSearchRequested(value));
    });
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _searchCtrl.dispose();
    _scroll.dispose();
    _collapsed.dispose();
    _cartBump.dispose();
    super.dispose();
  }

  /// App bar title: invisible at first, fades + slides in when the
  /// big title has scrolled up out of view.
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
                widget.store.name,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w800,
                  color: AppColors.navy,
                ),
              ),
              if ((widget.store.address ?? '').isNotEmpty)
                Text(
                  widget.store.address!,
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

  Widget _infoChip({
    IconData? icon,
    required String text,
    Color color = AppColors.navy,
    Color? bg,
    Color? border,
  }) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: bg ?? AppColors.white,
        borderRadius: BorderRadius.circular(20),
        border: border == null ? null : Border.all(color: border),
        boxShadow: border != null
            ? null
            : const [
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
            Icon(icon, size: 13, color: color),
            const SizedBox(width: 4),
          ],
          Text(
            text,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w700,
              color: color,
            ),
          ),
        ],
      ),
    );
  }

  /// Big title header on the peach background. Scrolls away with the banner.
  Widget _storeHeader() {
    final st = widget.store;
    final cuisines = st.cuisines.join(', ');
    final chips = <Widget>[
      if (st.rating != null)
        DishRating(rating: st.rating, count: st.ratingCount, size: 12),
      if ((st.prepEta ?? '').isNotEmpty)
        _infoChip(icon: Icons.schedule, text: st.prepEta!),
      if (st.forTwo != null)
        _infoChip(icon: Icons.payments_outlined, text: '₹${st.forTwo} for two'),
      if (st.maxOff != null && st.maxOff! > 0)
        _infoChip(
          icon: Icons.local_offer_outlined,
          text: 'Up to ${st.maxOff}% OFF',
          color: AppColors.coral,
          bg: AppColors.coral.withValues(alpha: 0.10),
        ),
      if (st.pureVeg)
        _infoChip(
          text: 'PURE VEG',
          color: AppColors.success,
          bg: AppColors.white,
          border: AppColors.success,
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
                      st.name,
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
              const SizedBox(width: 10),
              ListenableBuilder(
                listenable: sl<WishlistStore>(),
                builder: (context, _) {
                  final saved = sl<WishlistStore>().isStoreSaved(st.id);
                  return GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onTap: () => _toggleFav(saved),
                    child: Container(
                      width: 42,
                      height: 42,
                      decoration: const BoxDecoration(
                        shape: BoxShape.circle,
                        color: AppColors.white,
                        boxShadow: [
                          BoxShadow(
                            color: Color(0x14000000),
                            blurRadius: 10,
                            offset: Offset(0, 3),
                          ),
                        ],
                      ),
                      child: Icon(
                        saved ? Icons.favorite : Icons.favorite_border,
                        color: saved ? AppColors.coral : AppColors.subtle,
                        size: 20,
                      ),
                    ),
                  );
                },
              ),
              const SizedBox(width: 8),
              Container(
                width: 54,
                height: 54,
                decoration: const BoxDecoration(
                  shape: BoxShape.circle,
                  color: AppColors.white,
                  boxShadow: [
                    BoxShadow(
                      color: Color(0x14000000),
                      blurRadius: 10,
                      offset: Offset(0, 3),
                    ),
                  ],
                ),
                clipBehavior: Clip.antiAlias,
                child: st.logo != null && st.logo!.isNotEmpty
                    ? AppImage(
                  image: st.logo!,
                  fit: BoxFit.cover,
                  fallbackIcon: Icons.store,
                )
                    : const Icon(Icons.store, color: AppColors.coral),
              ),
            ],
          ),
          if ((st.address ?? '').isNotEmpty) ...[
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
                    st.address!,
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

  /// Search field. Pinned at the top while scrolling.
  Widget _searchField() {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
      child: ValueListenableBuilder<TextEditingValue>(
        valueListenable: _searchCtrl,
        builder: (context, value, _) => PillSearchBox(
          child: TextField(
            controller: _searchCtrl,
            onChanged: _onSearchChanged,
            style: const TextStyle(fontSize: 14, color: AppColors.navy),
            decoration: InputDecoration(
              hintText: 'Search items in this store...',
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
              suffixIcon: value.text.isNotEmpty
                  ? IconButton(
                icon: const Icon(Icons.close),
                onPressed: () {
                  _searchCtrl.clear();
                  context.read<StoreBloc>().add(
                    StoreSearchRequested(''),
                  );
                },
              )
                  : null,
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return CartFlyScope(
      targetKey: _cartKey,
      bump: _cartBump,
      child: PeachBackdrop(
        child: Scaffold(
          backgroundColor: Colors.transparent,
          floatingActionButton: VoiceAgentLauncher(store: widget.store),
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
                              builder: (_) => CartScreen(store: widget.store),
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
          body: BlocBuilder<StoreBloc, StoreState>(
            builder: (context, state) {
              const gridDelegate = SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 2,
                childAspectRatio: 0.72,
                crossAxisSpacing: 12,
                mainAxisSpacing: 12,
              );

              final slivers = <Widget>[
                // 1. Big title header: scrolls away (name + address move to
                //    the app bar).
                SliverToBoxAdapter(child: _storeHeader()),
                // 2. Search: pinned at the top.
                SliverPersistentHeader(
                  pinned: true,
                  delegate: _PinnedBar(
                    height: 76,
                    child: Align(
                      alignment: Alignment.center,
                      child: _searchField(),
                    ),
                  ),
                ),
              ];

              if (state is StoreLoading) {
                slivers.add(
                  SliverPadding(
                    padding: const EdgeInsets.all(12),
                    sliver: SliverGrid(
                      gridDelegate: gridDelegate,
                      delegate: SliverChildBuilderDelegate(
                            (_, __) => const _ItemCardSkeleton(),
                        childCount: 6,
                      ),
                    ),
                  ),
                );
              } else if (state is StoreError) {
                slivers.add(
                  SliverFillRemaining(
                    hasScrollBody: false,
                    child: Center(child: Text(state.message)),
                  ),
                );
              } else if (state is StoreLoaded) {
                final items = state.items
                    .where((i) => VegPreference.matches(i.isVeg))
                    .toList();

                // 3. Banner: scrolls away.
                slivers.add(
                  SliverToBoxAdapter(
                    child: _StoreBannerStrip(
                      storeId: widget.store.id,
                      items: state.items,
                    ),
                  ),
                );

                // 4. Filters: pinned right below the search.
                if (state.categories.isNotEmpty) {
                  slivers.add(
                    SliverPersistentHeader(
                      pinned: true,
                      delegate: _PinnedBar(
                        height: 44,
                        child: ListView.builder(
                          scrollDirection: Axis.horizontal,
                          padding: const EdgeInsets.symmetric(horizontal: 12),
                          itemCount: state.categories.length + 1,
                          itemBuilder: (context, index) {
                            if (index == 0) {
                              final allSelected =
                                  state.selectedCategoryId == null;
                              return FilterPill(
                                label: 'All',
                                count: allSelected ? items.length : null,
                                selected: allSelected,
                                onTap: () => context.read<StoreBloc>().add(
                                  const StoreCategorySelected(null),
                                ),
                              );
                            }
                            final category = state.categories[index - 1];
                            final selected =
                                state.selectedCategoryId == category.id;
                            return FilterPill(
                              label: category.name,
                              count: selected ? items.length : null,
                              selected: selected,
                              onTap: () => context.read<StoreBloc>().add(
                                StoreCategorySelected(category.id),
                              ),
                            );
                          },
                        ),
                      ),
                    ),
                  );
                }

                // 5. Items.
                if (items.isEmpty) {
                  slivers.add(
                    const SliverFillRemaining(
                      hasScrollBody: false,
                      child: Center(
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(
                              Icons.restaurant_menu,
                              size: 44,
                              color: AppColors.subtle,
                            ),
                            SizedBox(height: 10),
                            Text(
                              'No items found',
                              style: TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w700,
                                color: AppColors.navy,
                              ),
                            ),
                            SizedBox(height: 4),
                            Text(
                              'Try another category or search',
                              style: TextStyle(
                                fontSize: 12.5,
                                color: AppColors.subtle,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  );
                } else {
                  slivers.add(
                    SliverPadding(
                      padding: const EdgeInsets.fromLTRB(12, 8, 12, 24),
                      sliver: SliverGrid(
                        gridDelegate: gridDelegate,
                        delegate: SliverChildBuilderDelegate(
                              (context, i) => CartFlyOrigin.track(
                            photo: items[i].image,
                            child: ItemCard(
                              item: items[i],
                              storeId: widget.store.id,
                              storeName: widget.store.name,
                              storeType: widget.store.type,
                            ),
                          ),
                          childCount: items.length,
                        ),
                      ),
                    ),
                  );
                }
              }

              return CustomScrollView(controller: _scroll, slivers: slivers);
            },
          ),
        ),
      ),
    );
  }
}

class _StoreBannerStrip extends StatefulWidget {
  final String storeId;
  final List<MenuItem> items;
  const _StoreBannerStrip({required this.storeId, required this.items});

  @override
  State<_StoreBannerStrip> createState() => _StoreBannerStripState();
}

class _StoreBannerStripState extends State<_StoreBannerStrip> {
  List<BannerModel>? _banners;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final items = await sl<StoreRemoteDataSource>().getStoreBanners(
        widget.storeId,
      );
      if (mounted) setState(() => _banners = items);
    } catch (_) {
      if (mounted) setState(() => _banners = const []);
    }
  }

  void _open(BannerModel banner) {
    if (banner.menuItem == null || banner.menuItem!.isEmpty || !mounted) return;
    MenuItem? match;
    for (final item in widget.items) {
      if (item.id == banner.menuItem) {
        match = item;
        break;
      }
    }
    if (match == null) return;
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => ItemDetailScreen(item: match!, storeId: widget.storeId),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final banners = _banners;
    if (banners == null || banners.isEmpty) return const SizedBox();
    return _AutoStorePager(banners: banners, onOpen: _open);
  }
}

class _AutoStorePager extends StatefulWidget {
  final List<BannerModel> banners;
  final void Function(BannerModel) onOpen;
  const _AutoStorePager({required this.banners, required this.onOpen});

  @override
  State<_AutoStorePager> createState() => _AutoStorePagerState();
}

class _AutoStorePagerState extends State<_AutoStorePager> {
  late final PageController _controller;
  Timer? _timer;
  int _index = 0;

  @override
  void initState() {
    super.initState();
    _controller = PageController();
    if (widget.banners.length > 1) {
      _timer = Timer.periodic(const Duration(seconds: 4), (_) {
        if (!mounted || !_controller.hasClients) return;
        final next = (_index + 1) % widget.banners.length;
        _controller.animateToPage(
          next,
          duration: const Duration(milliseconds: 400),
          curve: Curves.easeInOut,
        );
      });
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 170,
      child: Stack(
        children: [
          PageView.builder(
            controller: _controller,
            padEnds: false,
            onPageChanged: (i) => setState(() => _index = i),
            itemCount: widget.banners.length,
            itemBuilder: (_, i) {
              final banner = widget.banners[i];
              return Padding(
                padding: const EdgeInsets.fromLTRB(12, 8, 12, 4),
                child: _StoreBannerCard(
                  banner: banner,
                  onTap: () => widget.onOpen(banner),
                ),
              );
            },
          ),
          if (widget.banners.length > 1)
            Positioned(
              bottom: 10,
              left: 0,
              right: 0,
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  for (var i = 0; i < widget.banners.length; i++)
                    Container(
                      width: _index == i ? 16 : 6,
                      height: 6,
                      margin: const EdgeInsets.symmetric(horizontal: 2),
                      decoration: BoxDecoration(
                        color: _index == i ? Colors.white : Colors.white54,
                        borderRadius: BorderRadius.circular(3),
                      ),
                    ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _StoreBannerCard extends StatelessWidget {
  final BannerModel banner;
  final VoidCallback onTap;
  const _StoreBannerCard({required this.banner, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(16),
          color: AppColors.mutedBg,
        ),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(16),
          child: Stack(
            fit: StackFit.expand,
            children: [
              if (banner.image != null && banner.image!.isNotEmpty)
                AppImage(image: banner.image!, fit: BoxFit.cover),
              if (banner.image == null || banner.image!.isEmpty)
                Container(color: AppColors.mutedBg),
              Container(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [
                      Colors.transparent,
                      Colors.black.withValues(alpha: 0.7),
                    ],
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisAlignment: MainAxisAlignment.end,
                  children: [
                    Text(
                      banner.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 16,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    if (banner.subtitle != null && banner.subtitle!.isNotEmpty)
                      Text(
                        banner.subtitle!,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: Colors.white70,
                          fontSize: 12,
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
  }
}

class _ItemCardSkeleton extends StatelessWidget {
  const _ItemCardSkeleton();

  @override
  Widget build(BuildContext context) {
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(18),
        boxShadow: const [
          BoxShadow(
            color: Color(0x14000000),
            blurRadius: 12,
            offset: Offset(0, 4),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(child: Container(color: AppColors.mutedBg)),
          Padding(
            padding: const EdgeInsets.all(10),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  height: 14,
                  width: 110,
                  decoration: BoxDecoration(
                    color: AppColors.mutedBg,
                    borderRadius: BorderRadius.circular(6),
                  ),
                ),
                const SizedBox(height: 8),
                Container(
                  height: 12,
                  width: 70,
                  decoration: BoxDecoration(
                    color: AppColors.mutedBg,
                    borderRadius: BorderRadius.circular(6),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class ItemCard extends StatelessWidget {
  final MenuItem item;
  final String storeId;
  final String? storeName;
  final String? storeType;
  final String? counterId;
  final String? counterName;
  final String? counterLogo;
  const ItemCard({
    super.key,
    required this.item,
    required this.storeId,
    this.storeName,
    this.storeType,
    this.counterId,
    this.counterName,
    this.counterLogo,
  });

  @override
  Widget build(BuildContext context) {
    final hasDiscount = item.discountPercent > 0;
    return GestureDetector(
      onTap: () => Navigator.of(context).push(
        MaterialPageRoute(
          builder: (_) => ItemDetailScreen(
            item: item,
            storeId: storeId,
            storeName: storeName,
            storeType: storeType,
            counterId: counterId,
            counterName: counterName,
          ),
        ),
      ),
      child: Container(
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(18),
          boxShadow: const [
            BoxShadow(
              color: Color(0x14000000),
              blurRadius: 12,
              offset: Offset(0, 4),
            ),
          ],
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
                      top: Radius.circular(18),
                    ),
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        if (item.image != null && item.image!.isNotEmpty)
                          AppImage(
                            image: item.image!,
                            width: double.infinity,
                            fit: BoxFit.cover,
                            fallbackIcon: Icons.fastfood,
                          )
                        else
                          Container(
                            color: AppColors.mutedBg,
                            child: const Icon(
                              Icons.fastfood,
                              color: AppColors.coral,
                              size: 32,
                            ),
                          ),
                        // Corner ribbon: discount first, else COMBO.
                        if (hasDiscount)
                          Positioned(
                            top: 0,
                            right: 0,
                            child: CornerRibbon(
                              text:
                              '${item.discountPercent.toStringAsFixed(0)}% OFF',
                              color: AppColors.navy,
                            ),
                          )
                        else if (item.isCombo)
                          const Positioned(
                            top: 0,
                            right: 0,
                            child: CornerRibbon(
                              text: 'COMBO',
                              color: AppColors.coral,
                            ),
                          ),
                      ],
                    ),
                  ),
                  if (item.isCombo && hasDiscount)
                    const Positioned(
                      left: 8,
                      top: 8,
                      child: _GridTag(text: 'COMBO', color: AppColors.coral),
                    ),
                  if (item.rating != null || item.hasBogo)
                    Positioned(
                      left: 8,
                      bottom: 8,
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          if (item.rating != null)
                            RatingBadge(rating: item.rating!),
                          if (item.rating != null && item.hasBogo)
                            const SizedBox(width: 4),
                          if (item.hasBogo)
                            _GridTag(
                              text: item.bogoLabel,
                              color: AppColors.navy,
                            ),
                        ],
                      ),
                    ),
                  Positioned(
                    right: 4,
                    bottom: 4,
                    child: WishlistHeart(itemId: item.id),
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
                        child: Text(
                          item.name,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: AppColors.navy,
                          ),
                        ),
                      ),
                    ],
                  ),
                  if (counterName != null && counterName!.isNotEmpty) ...[
                    const SizedBox(height: 2),
                    Row(
                      children: [
                        if (counterLogo != null && counterLogo!.isNotEmpty)
                          ClipOval(
                            child: AppImage(
                              image: counterLogo!,
                              width: 12,
                              height: 12,
                              fit: BoxFit.cover,
                              fallbackIcon: Icons.store,
                              fallbackSize: 8,
                            ),
                          )
                        else
                          const Icon(
                            Icons.storefront,
                            size: 11,
                            color: AppColors.subtle,
                          ),
                        const SizedBox(width: 3),
                        Expanded(
                          child: Text(
                            counterName!,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 10.5,
                              color: AppColors.subtle,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                  if (item.freeDelivery)
                    const Padding(
                      padding: EdgeInsets.only(top: 2),
                      child: Row(
                        children: [
                          Icon(
                            Icons.delivery_dining_outlined,
                            size: 12,
                            color: AppColors.success,
                          ),
                          SizedBox(width: 4),
                          Text(
                            'Free delivery',
                            style: TextStyle(
                              color: AppColors.success,
                              fontSize: 11,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ],
                      ),
                    ),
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
                                Text(
                                  'Rs. ${item.price.toStringAsFixed(0)}',
                                  style: const TextStyle(
                                    fontSize: 12,
                                    color: AppColors.subtle,
                                    decoration: TextDecoration.lineThrough,
                                  ),
                                ),
                                const SizedBox(width: 6),
                              ],
                              Text(
                                'Rs. ${item.effectivePrice.toStringAsFixed(0)}',
                                style: const TextStyle(
                                  fontSize: 14,
                                  color: AppColors.coral,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      AddToCartButton(
                        item: item,
                        storeId: storeId,
                        storeName: storeName,
                        storeType: storeType,
                        counterId: counterId,
                        counterName: counterName,
                      ),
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
}

class _GridTag extends StatelessWidget {
  final String text;
  final Color color;
  const _GridTag({required this.text, required this.color});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(6),
      ),
      child: Text(
        text,
        style: const TextStyle(
          color: Colors.white,
          fontSize: 10,
          fontWeight: FontWeight.w800,
        ),
      ),
    );
  }
}