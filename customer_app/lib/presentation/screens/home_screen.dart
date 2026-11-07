import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/app_image.dart';
import '../../data/datasources/remote_datasources.dart';
import '../../data/models/models.dart';
import '../../domain/entities/entities.dart';
import '../../domain/usecases/usecases.dart';
import '../blocs/auth/auth_bloc.dart';
import '../blocs/home/home_bloc.dart';
import '../blocs/order/order_bloc.dart';
import '../widgets/voice_agent_launcher.dart';
import 'store_screen.dart';
import 'hall_screen.dart';
import 'search_screen.dart';
import 'orders_screen.dart';
import 'profile_screen.dart';
import 'item_detail_screen.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return MultiBlocProvider(
      providers: [
        BlocProvider(create: (_) => sl<HomeBloc>()..add(HomeLoadRequested())),
        BlocProvider(create: (_) => sl<AuthBloc>()),
        BlocProvider(create: (_) => sl<OrderBloc>()),
      ],
      child: const _HomeShell(),
    );
  }
}

class _HomeShell extends StatefulWidget {
  const _HomeShell();

  @override
  State<_HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<_HomeShell> {
  int _tabIndex = 0;
  List<BannerModel> _banners = [];
  List<MenuItem> _combos = [];
  Set<String> _comboIds = {};
  Map<String, String> _storeLogoByItem = {};
  Map<String, String> _catNameByItem = {};
  List<GlobalCategoryModel> _globalCats = [];
  List<MenuItem> _catItems = [];
  bool _catLoading = false;
  bool _extrasLoading = true;
  String _profileImage = '';
  String _profileName = '';
  String _profileId = '';
  List<String> _homeCategories = [];
  String _selectedCategory = 'All';

  @override
  void initState() {
    super.initState();
    _loadHomeExtras();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    precacheImage(const AssetImage('assets/img.png'), context);
  }

  Future<void> _loadHomeExtras() async {
    final ds = sl<StoreRemoteDataSource>();
    // All calls together, not one by one. Each fills screen on arrival.
    ds.getGlobalBanners().then((banners) {
      if (!mounted) return;
      setState(() => _banners = banners);
    }).catchError((_) {});
    ds.getHomeCombos().then((combos) {
      if (!mounted) return;
      setState(() {
        _combos = combos.map(_mapMenuItem).toList();
        _comboIds = {
          for (final m in combos)
            if (m.isCombo) m.id,
        };
        _storeLogoByItem = {
          for (final m in combos)
            if ((m.storeLogo ?? '').isNotEmpty) m.id: m.storeLogo!,
        };
        _catNameByItem = {
          for (final m in combos)
            if ((m.categoryName ?? '').isNotEmpty) m.id: m.categoryName!,
        };
      });
    }).catchError((_) {});
    Future.wait([
      ds.getHomeCategories().then((cats) {
        if (!mounted) return;
        setState(() => _homeCategories = cats);
      }).catchError((_) {}),
      ds.getGlobalCategories().then((cats) {
        if (!mounted) return;
        setState(() => _globalCats = cats);
      }).catchError((_) {}),
      sl<GetProfile>().call().then((profile) {
        if (!mounted) return;
        setState(() {
          _profileImage = profile.profileImage ?? '';
          // The voice agent greets the customer with this.
          _profileName = profile.name ?? '';
          // ...and ranks the shops they hold a coupon for first with this.
          _profileId = profile.id;
        });
      }).catchError((_) {}),
    ]).then((_) {
      if (!mounted) return;
      setState(() => _extrasLoading = false);
    });
  }

  String _greeting() {
    final h = DateTime.now().hour;
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  }

  MenuItem _mapMenuItem(MenuItemModel m) => MenuItem(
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
        hall: m.hall,
        isAvailable: m.isAvailable,
        freeDelivery: m.freeDelivery,
        discountPercent: m.discountPercent,
        offerType: m.offerType,
        bogoBuyX: m.bogoBuyX,
        bogoGetY: m.bogoGetY,
        variants: m.variants.map((v) => ItemOption(name: v.name, price: v.price)).toList(),
        addOns: m.addOns.map((a) => ItemOption(name: a.name, price: a.price)).toList(),
      );

  List<MenuItem> _filteredCombos() {
    if (_selectedCategory == 'All') return _combos;
    return _combos
        .where((c) =>
            (_catNameByItem[c.id] ?? '').toLowerCase() ==
            _selectedCategory.toLowerCase())
        .toList();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: IndexedStack(
          index: _tabIndex,
          children: [
            _buildHomeTab(context),
            const OrdersScreen(),
            const ProfileScreen(),
          ],
        ),
      ),
      // Home tab only. Switching tabs removes it, which ends any call -- the
      // agent has nothing to say about orders or the account page.
      floatingActionButton: _tabIndex == 0
          ? VoiceAgentLauncher(
              customerName: _profileName,
              customerId: _profileId,
              onOpenShop: (slug) => _openDiscoveredShop(context, slug),
            )
          : null,
      bottomNavigationBar: BottomNavigationBar(
        currentIndex: _tabIndex,
        onTap: (index) {
          setState(() => _tabIndex = index);
          if (index == 1) {
            context.read<OrderBloc>().add(MyOrdersRequested());
          } else if (index == 2) {
            context.read<AuthBloc>().add(AuthCheckRequested());
          }
        },
        type: BottomNavigationBarType.fixed,
        selectedItemColor: AppColors.coral,
        unselectedItemColor: AppColors.subtle,
        items: const [
          BottomNavigationBarItem(icon: Icon(Icons.home), label: 'Home'),
          BottomNavigationBarItem(icon: Icon(Icons.receipt_long), label: 'Orders'),
          BottomNavigationBarItem(icon: Icon(Icons.person_outline), label: 'Account'),
        ],
      ),
    );
  }

  Widget _buildHomeTab(BuildContext context) {
    return RefreshIndicator(
      color: AppColors.coral,
      onRefresh: () async {
        context.read<HomeBloc>().add(HomeLoadRequested());
        await _loadHomeExtras();
      },
      child: CustomScrollView(
        slivers: [
          // 1. Location row + profile.
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
              child: Row(
                children: [
                  const Icon(Icons.location_on, color: AppColors.coral, size: 22),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(_greeting(),
                            style: const TextStyle(
                                fontSize: 19,
                                fontWeight: FontWeight.w800,
                                color: AppColors.navy)),
                        const Text('What are you craving today?',
                            style: TextStyle(fontSize: 13, color: AppColors.subtle)),
                      ],
                    ),
                  ),
                  GestureDetector(
                    onTap: () => setState(() => _tabIndex = 2),
                    child: _profileImage.isNotEmpty
                        ? ClipOval(
                            child: AppImage(
                              image: _profileImage,
                              width: 40,
                              height: 40,
                              fit: BoxFit.cover,
                              fallbackIcon: Icons.person_outline,
                              fallbackSize: 22,
                            ),
                          )
                        : const CircleAvatar(
                            backgroundColor: AppColors.mutedBg,
                            child: Icon(Icons.person_outline,
                                color: AppColors.navy),
                          ),
                  ),
                ],
              ),
            ),
          ),
          // 2. Logo, full width. Grey box holds size while decoding.
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
              child: AspectRatio(
                aspectRatio: 3 / 2,
                child: Container(
                  decoration: BoxDecoration(
                    color: AppColors.mutedBg,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: Image.asset(
                    'assets/img.png',
                    width: double.infinity,
                    height: double.infinity,
                    fit: BoxFit.cover,
                    errorBuilder: (_, __, ___) => const Center(
                      child: Text('Sopzy',
                          style: TextStyle(
                              fontSize: 28,
                              fontWeight: FontWeight.w800,
                              color: AppColors.coral)),
                    ),
                  ),
                ),
              ),
            ),
          ),
          // 3. Search bar.
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
              child: GestureDetector(
                onTap: () => Navigator.of(context).push(
                  MaterialPageRoute(builder: (_) => const SearchScreen()),
                ),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
                  decoration: BoxDecoration(
                    color: AppColors.mutedBg,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: AppColors.cardBorder),
                  ),
                  child: const Row(
                    children: [
                      Icon(Icons.search, color: AppColors.subtle),
                      SizedBox(width: 8),
                      Text('Search restaurants, dishes...',
                          style: TextStyle(color: AppColors.subtle, fontSize: 14)),
                    ],
                  ),
                ),
              ),
            ),
          ),
          // 4. Banner carousel (same size as store banner: 170).
          // Own widget so swipe redraws banner only, not full screen.
          // Grey box holds size while API loads.
          if (_extrasLoading)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(12, 8, 12, 4),
                child: Container(
                  height: 158,
                  decoration: BoxDecoration(
                    color: AppColors.mutedBg,
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
              ),
            )
          else if (_banners.isNotEmpty)
            SliverToBoxAdapter(
              child: _HomeBannerCarousel(
                banners: _banners,
                onOpen: (b) => _openBanner(context, b),
              ),
            ),
          // 5. What's on your mind? Big photo circles, no boxes.
          // Tap filters Popular below in place. All resets.
          if (_globalCats.isNotEmpty || _homeCategories.isNotEmpty)
            SliverToBoxAdapter(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Padding(
                    padding: EdgeInsets.fromLTRB(16, 8, 16, 0),
                    child: Text("What's on your mind?",
                        style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                            color: AppColors.navy)),
                  ),
                  SizedBox(
                    height: 112,
                    child: Builder(builder: (context) {
                      final cats = (_globalCats.isNotEmpty
                              ? _globalCats
                                  .map((c) => (c.name, c.image))
                                  .toList()
                              : _homeCategories
                                  .map((c) => (c, null))
                                  .toList())
                          .take(5)
                          .toList();
                      return ListView.builder(
                        scrollDirection: Axis.horizontal,
                        padding:
                            const EdgeInsets.fromLTRB(12, 8, 12, 8),
                        itemCount: cats.length,
                        itemBuilder: (context, i) {
                          final label = cats[i].$1;
                          final image = cats[i].$2;
                          return _catCircle(
                            label: label,
                            image: image,
                            selected:
                                _selectedCategory == label,
                            onTap: () => _selectCategory(
                                _selectedCategory == label
                                    ? 'All'
                                    : label),
                          );
                        },
                      );
                    }),
                  ),
                ],
              ),
            ),
          // 6. Popular near you. Category tap filters here in place.
          if (_selectedCategory == 'All'
              ? _filteredCombos().isNotEmpty
              : (_catLoading || _catItems.isNotEmpty))
            SliverToBoxAdapter(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Padding(
                    padding:
                        const EdgeInsets.fromLTRB(16, 8, 16, 4),
                    child: Text(
                        _selectedCategory == 'All'
                            ? 'Popular near you'
                            : '${_selectedCategory} near you',
                        style: const TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                            color: AppColors.navy)),
                  ),
                  if (_catLoading &&
                      _selectedCategory != 'All')
                    const SizedBox(
                      height: 120,
                      child: Center(
                          child: CircularProgressIndicator(
                              color: AppColors.coral)),
                    )
                  else
                    SizedBox(
                      height: 232,
                      child: Builder(builder: (context) {
                        final list =
                            _selectedCategory == 'All'
                                ? _filteredCombos()
                                : _catItems;
                        return ListView.builder(
                          scrollDirection: Axis.horizontal,
                          padding: const EdgeInsets.fromLTRB(
                              16, 4, 16, 8),
                          itemCount: list.length,
                          itemBuilder: (context, i) =>
                              homeComboCard(
                                  context,
                                  list[i],
                                  _comboIds,
                                  _storeLogoByItem[
                                          list[i].id] ??
                                      ''),
                        );
                      }),
                    ),
                ],
              ),
            ),
          // 8. Stores: vertical big cards.
          SliverToBoxAdapter(
            child: BlocBuilder<HomeBloc, HomeState>(
              builder: (context, state) {
                if (state is HomeLoading || state is HomeInitial) {
                  return const Padding(
                    padding: EdgeInsets.all(32),
                    child: Center(
                        child: CircularProgressIndicator(
                            color: AppColors.coral)),
                  );
                }
                if (state is HomeError) {
                  return Padding(
                    padding: const EdgeInsets.all(24),
                    child: Center(child: Text(state.message)),
                  );
                }
                final allStores =
                    state is HomeLoaded ? state.stores : const <Store>[];
                var stores = allStores;
                // Food category tap hides shops without that dish.
                if (_selectedCategory != 'All' && _catItems.isNotEmpty) {
                  final withDish = <String>{
                    for (final c in _catItems) ...[
                      if ((c.store ?? '').isNotEmpty) c.store!,
                      if ((c.hall ?? '').isNotEmpty) c.hall!,
                    ],
                  };
                  stores = stores
                      .where((s) =>
                          withDish.contains(s.id) ||
                          withDish.contains(s.storeId))
                      .toList();
                }
                if (allStores.isEmpty) {
                  return const Padding(
                    padding: EdgeInsets.all(24),
                    child: Center(
                        child: Text('No stores available yet',
                            style: TextStyle(color: AppColors.subtle))),
                  );
                }
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Padding(
                      padding:
                          const EdgeInsets.fromLTRB(16, 8, 16, 4),
                      child: Text(
                          '${stores.length} place${stores.length == 1 ? '' : 's'} near you',
                          style: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w700,
                              color: AppColors.navy)),
                    ),
                    for (final store in stores)
                      homeStoreBigCard(context, store,
                          _catPhotosFor(store)),
                  ],
                );
              },
            ),
          ),
          const SliverToBoxAdapter(child: SizedBox(height: 16)),
        ],
      ),
    );
  }

  Widget _catCircle({
    required String label,
    required String? image,
    required bool selected,
    required VoidCallback onTap,
  }) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 6),
      child: GestureDetector(
        onTap: onTap,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Stack(
              clipBehavior: Clip.none,
              children: [
                Container(
                  width: 72,
                  height: 72,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: AppColors.mutedBg,
                    border: selected
                        ? Border.all(
                            color: AppColors.coral, width: 3)
                        : Border.all(
                            color: AppColors.cardBorder),
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: image != null && image.isNotEmpty
                      ? AppImage(
                          image: image,
                          width: 72,
                          height: 72,
                          fit: BoxFit.cover,
                          fallbackIcon: Icons.fastfood,
                          fallbackSize: 28,
                        )
                      : Icon(
                          label == 'All'
                              ? Icons.check
                              : Icons.fastfood_outlined,
                          color: selected
                              ? Colors.white
                              : AppColors.coral,
                          size: 28,
                        ),
                ),
                if (selected)
                  Positioned(
                    right: -2,
                    bottom: -2,
                    child: Container(
                      width: 24,
                      height: 24,
                      decoration: const BoxDecoration(
                        shape: BoxShape.circle,
                        color: AppColors.coral,
                      ),
                      child: const Icon(Icons.check,
                          color: Colors.white, size: 15),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 4),
            SizedBox(
              width: 76,
              child: Text(label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                      fontSize: 12, color: AppColors.navy)),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _selectCategory(String label) async {
    if (label == 'All') {
      setState(() {
        _selectedCategory = 'All';
        _catItems = [];
      });
      return;
    }
    setState(() {
      _selectedCategory = label;
      _catLoading = true;
      _catItems = [];
    });
    try {
      final models =
          await sl<StoreRemoteDataSource>().getCategoryItems(label);
      if (!mounted) return;
      setState(() {
        _catItems = models.map(_mapMenuItem).toList();
        _comboIds = {
          ..._comboIds,
          for (final m in models)
            if (m.isCombo) m.id,
        };
        _storeLogoByItem = {
          ..._storeLogoByItem,
          for (final m in models)
            if ((m.storeLogo ?? '').isNotEmpty) m.id: m.storeLogo!,
        };
        _catLoading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _catLoading = false);
    }
  }

  /// Matching dish photos for one shop when a food category is picked.
  /// Empty = card keeps top dishes.
  List<String> _catPhotosFor(Store s) {
    if (_selectedCategory == 'All' || _catItems.isEmpty) return const [];
    return [
      for (final c in _catItems)
        if ((c.image ?? '').isNotEmpty &&
            (c.store == s.id || c.store == s.storeId || c.hall == s.id || c.hall == s.storeId))
          c.image!,
    ];
  }

  Future<void> _openBanner(
      BuildContext context, BannerModel banner) async {
    final state = context.read<HomeBloc>().state;
    if (state is! HomeLoaded) return;
    Store? match;
    if (banner.store != null && banner.store!.isNotEmpty) {
      for (final s in state.stores) {
        if (s.id == banner.store || s.storeId == banner.store) {
          match = s;
          break;
        }
      }
    }
    // Item link first: open the exact item.
    if (banner.menuItem != null &&
        banner.menuItem!.isNotEmpty &&
        match != null) {
      try {
        final models = await sl<StoreRemoteDataSource>()
            .getMenuItems(match.storeId.isNotEmpty ? match.storeId : match.id);
        MenuItemModel? found;
        for (final m in models) {
          if (m.id == banner.menuItem) {
            found = m;
            break;
          }
        }
        if (found != null && context.mounted) {
          Navigator.of(context).push(
            MaterialPageRoute(
                builder: (_) => ItemDetailScreen(
                    // Cart needs the ObjectId, not the slug.
                    item: _mapMenuItem(found!),
                    storeId: match!.id)),
          );
          return;
        }
      } catch (_) {
        // Fall through to store below.
      }
    }
    // Store-only banner (or item not found): open the store.
    // Food courts open as one hall page, counters live inside.
    if (match != null && context.mounted) {
      final found = match;
      Navigator.of(context).push(
        MaterialPageRoute(
            builder: (_) => found.type == 'food_court'
                ? HallScreen(hall: found)
                : StoreScreen(store: found)),
      );
    }
  }

  /// Opens a shop the voice agent found, from its slug. The home feed already
  /// holds most stores; one that is not in it (the feed is capped) is fetched by
  /// searching its slug, which the store search matches on.
  Future<void> _openDiscoveredShop(BuildContext context, String slug) async {
    Store? match;
    final state = context.read<HomeBloc>().state;
    if (state is HomeLoaded) {
      for (final s in state.stores) {
        if (s.storeId == slug) {
          match = s;
          break;
        }
      }
    }
    if (match == null) {
      try {
        for (final s in await sl<SearchStores>().call(slug)) {
          if (s.storeId == slug) {
            match = s;
            break;
          }
        }
      } catch (_) {
        // Falls through to the message below.
      }
    }
    if (!context.mounted) return;
    if (match == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Could not open that shop.')),
      );
      return;
    }
    final found = match;
    Navigator.of(context).push(
      MaterialPageRoute(
          builder: (_) => found.type == 'food_court'
              ? HallScreen(hall: found)
              : StoreScreen(store: found)),
    );
  }
}

class _HomeBannerCarousel extends StatefulWidget {
  final List<BannerModel> banners;
  final void Function(BannerModel) onOpen;
  const _HomeBannerCarousel({required this.banners, required this.onOpen});

  @override
  State<_HomeBannerCarousel> createState() => _HomeBannerCarouselState();
}

class _HomeBannerCarouselState extends State<_HomeBannerCarousel> {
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
        _controller.animateToPage(next,
            duration: const Duration(milliseconds: 400),
            curve: Curves.easeInOut);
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
            itemCount: widget.banners.length,
            onPageChanged: (i) => setState(() => _index = i),
            itemBuilder: (_, i) =>
                _HomeBannerCard(banner: widget.banners[i], onOpen: widget.onOpen),
          ),
          if (widget.banners.length > 1)
            Positioned(
              bottom: 10,
              left: 0,
              right: 0,
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: List.generate(
                  widget.banners.length,
                  (i) => Container(
                    width: _index == i ? 16 : 6,
                    height: 6,
                    margin: const EdgeInsets.symmetric(horizontal: 2),
                    decoration: BoxDecoration(
                      color:
                          _index == i ? Colors.white : Colors.white54,
                      borderRadius: BorderRadius.circular(3),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _HomeBannerCard extends StatelessWidget {
  final BannerModel banner;
  final void Function(BannerModel) onOpen;
  const _HomeBannerCard({required this.banner, required this.onOpen});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 8, 12, 4),
      child: GestureDetector(
        onTap: () => onOpen(banner),
        child: Container(
          decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(14),
              color: AppColors.mutedBg),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(14),
            child: Stack(
              fit: StackFit.expand,
              children: [
                AppImage(
                  image: banner.image,
                  fit: BoxFit.cover,
                  fallbackIcon: Icons.fastfood,
                  fallbackSize: 48,
                ),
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
                      if ((banner.storeName ?? '').isNotEmpty)
                        Row(
                          children: [
                            if ((banner.storeLogo ?? '').isNotEmpty)
                              ClipOval(
                                child: AppImage(
                                  image: banner.storeLogo,
                                  width: 16,
                                  height: 16,
                                  fit: BoxFit.cover,
                                  fallbackIcon: Icons.store,
                                  fallbackSize: 10,
                                ),
                              )
                            else
                              const Icon(Icons.store,
                                  color: Colors.white, size: 14),
                            const SizedBox(width: 4),
                            Expanded(
                              child: Text(banner.storeName!,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                      color: Colors.white,
                                      fontSize: 12)),
                            ),
                          ],
                        ),
                      Text(
                        banner.title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                            color: Colors.white,
                            fontSize: 16,
                            fontWeight: FontWeight.w800),
                      ),
                      if ((banner.subtitle ?? '').isNotEmpty)
                        Text(banner.subtitle!,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                                color: Colors.white70, fontSize: 12)),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

Widget homeComboCard(BuildContext context, MenuItem combo,
    Set<String> comboIds, String storeLogo) {
    return GestureDetector(
      onTap: () => Navigator.of(context).push(
        MaterialPageRoute(
            builder: (_) =>
                ItemDetailScreen(item: combo, storeId: combo.store ?? '')),
      ),
      child: Container(
        width: 170,
        margin: const EdgeInsets.only(right: 12),
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.cardBorder),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
              height: 120,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  ClipRRect(
                    borderRadius: const BorderRadius.vertical(
                        top: Radius.circular(12)),
                    child: AppImage(
                      image: combo.image,
                      fit: BoxFit.cover,
                      fallbackIcon: Icons.fastfood,
                    ),
                  ),
                  if (comboIds.contains(combo.id))
                    const Positioned(
                      left: 8,
                      top: 8,
                      child:
                          _Tag(text: 'COMBO', color: AppColors.coral),
                    ),
                  if (combo.discountPercent > 0)
                    Positioned(
                      right: 8,
                      top: 8,
                      child: _Tag(
                          text:
                              '${combo.discountPercent.toStringAsFixed(0)}% OFF',
                          color: AppColors.navy),
                    ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(combo.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w600,
                          color: AppColors.navy)),
                  const SizedBox(height: 2),
                  if ((combo.storeName ?? '').isNotEmpty)
                    Row(
                      children: [
                        if (storeLogo.isNotEmpty)
                          ClipOval(
                            child: AppImage(
                              image: storeLogo,
                              width: 16,
                              height: 16,
                              fit: BoxFit.cover,
                              fallbackIcon: Icons.store,
                              fallbackSize: 10,
                            ),
                          ),
                        if (storeLogo.isNotEmpty)
                          const SizedBox(width: 4),
                        Expanded(
                          child: Text(combo.storeName!,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                  fontSize: 11,
                                  color: AppColors.subtle)),
                        ),
                      ],
                    ),
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      if (combo.discountPercent > 0)
                        Text('Rs. ${combo.price.toStringAsFixed(0)}',
                            style: const TextStyle(
                                fontSize: 12,
                                color: AppColors.subtle,
                                decoration: TextDecoration.lineThrough)),
                      if (combo.discountPercent > 0)
                        const SizedBox(width: 6),
                      Text(
                          'Rs. ${combo.effectivePrice.toStringAsFixed(0)}',
                          style: const TextStyle(
                              fontSize: 14,
                              color: AppColors.coral,
                              fontWeight: FontWeight.w700)),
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

Widget homeStoreBigCard(
    BuildContext context, Store store, List<String> catPhotos) {
    return GestureDetector(
      onTap: () => Navigator.of(context).push(
        MaterialPageRoute(
            builder: (_) => store.type == 'food_court'
                ? HallScreen(hall: store)
                : StoreScreen(store: store)),
      ),
      child: Container(
        margin: const EdgeInsets.fromLTRB(16, 4, 16, 12),
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AppColors.cardBorder),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
              height: 180,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  ClipRRect(
                    borderRadius: const BorderRadius.vertical(
                        top: Radius.circular(16)),
                    child: _StoreGallery(
                        key: ValueKey(store.id),
                        store: store,
                        overridePhotos: catPhotos),
                  ),
                  const Positioned(
                    left: 12,
                    bottom: 12,
                    child: _Tag(
                        text: '20% OFF up to Rs.100',
                        color: Color(0x99000000)),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(store.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w700,
                          color: AppColors.navy)),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(
                          color: const Color(0xFF1FA64B),
                          borderRadius: BorderRadius.circular(6),
                        ),
                        child: const Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text('4.2',
                                style: TextStyle(
                                    color: Colors.white,
                                    fontSize: 12,
                                    fontWeight: FontWeight.w700)),
                            SizedBox(width: 2),
                            Icon(Icons.star,
                                color: Colors.white, size: 12),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      const Text('25–30 mins',
                          style: TextStyle(
                              fontSize: 13, color: AppColors.subtle)),
                      const SizedBox(width: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(
                          color:
                              AppColors.coral.withValues(alpha: 0.1),
                          borderRadius: BorderRadius.circular(6),
                        ),
                        child: Text(store.type.toUpperCase(),
                            style: const TextStyle(
                                color: AppColors.coral,
                                fontSize: 11,
                                fontWeight: FontWeight.w700)),
                      ),
                    ],
                  ),
                  if ((store.address ?? '').isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(store.address!,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                            fontSize: 12, color: AppColors.subtle)),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

class _StoreGallery extends StatefulWidget {
  final Store store;
  final List<String> overridePhotos;
  const _StoreGallery(
      {super.key, required this.store, this.overridePhotos = const []});

  @override
  State<_StoreGallery> createState() => _StoreGalleryState();
}

class _StoreGalleryState extends State<_StoreGallery> {
  List<String> _photos = [];
  int _page = 0;
  final _pageCtrl = PageController();
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    if (widget.overridePhotos.isNotEmpty) {
      _photos = widget.overridePhotos.take(5).toList();
      // Timer starts after first frame so hasClients is ready.
      WidgetsBinding.instance.addPostFrameCallback(
          (_) => _startAutoSlide(_photos.length));
    } else {
      _load();
    }
  }

  @override
  void didUpdateWidget(covariant _StoreGallery old) {
    super.didUpdateWidget(old);
    if (widget.store.id != old.store.id) {
      // Card now shows another shop: drop old photos, load fresh.
      _timer?.cancel();
      _page = 0;
      _photos = [];
      if (widget.overridePhotos.isNotEmpty) {
        setState(
            () => _photos = widget.overridePhotos.take(5).toList());
        _startAutoSlide(_photos.length);
      } else {
        setState(() {});
        _load();
      }
      return;
    }
    if (widget.overridePhotos != old.overridePhotos) {
      _timer?.cancel();
      _page = 0;
      if (widget.overridePhotos.isNotEmpty) {
        if (_pageCtrl.hasClients) _pageCtrl.jumpToPage(0);
        setState(
            () => _photos = widget.overridePhotos.take(5).toList());
        _startAutoSlide(_photos.length);
      } else {
        _load();
      }
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    _pageCtrl.dispose();
    super.dispose();
  }

  void _startAutoSlide(int count) {
    _timer?.cancel();
    if (count < 2) return;
    _timer = Timer.periodic(const Duration(seconds: 4), (_) {
      if (!mounted || !_pageCtrl.hasClients) return;
      final next = (_page + 1) % count;
      _pageCtrl.animateToPage(
        next,
        duration: const Duration(milliseconds: 400),
        curve: Curves.easeInOut,
      );
    });
  }

  Future<void> _load() async {
    final wantId = widget.store.id;
    try {
      final photos = await sl<StoreRemoteDataSource>().getStoreTopDishes(
          widget.store.storeId.isNotEmpty
              ? widget.store.storeId
              : widget.store.id);
      // Late reply for an old shop, or category photos won: ignore.
      if (!mounted ||
          widget.store.id != wantId ||
          widget.overridePhotos.isNotEmpty) return;
      final top = photos.take(5).toList();
      setState(() => _photos = top);
      _startAutoSlide(top.length);
    } catch (_) {
      // Falls back to logo below.
    }
  }

  @override
  Widget build(BuildContext context) {
    final photos = _photos.isNotEmpty
        ? _photos
        : [
            if ((widget.store.logo ?? '').isNotEmpty)
              widget.store.logo!,
          ];
    if (photos.isEmpty) {
      return Container(
        color: AppColors.mutedBg,
        child: const Center(
            child: Icon(Icons.store,
                color: AppColors.coral, size: 48)),
      );
    }
    if (photos.length == 1) {
      return AppImage(
          image: photos.first,
          width: double.infinity,
          fit: BoxFit.cover,
          fallbackIcon: Icons.store,
          fallbackSize: 48);
    }
    return Stack(
      fit: StackFit.expand,
      children: [
        PageView.builder(
          controller: _pageCtrl,
          itemCount: photos.length,
          onPageChanged: (i) => setState(() => _page = i),
          itemBuilder: (_, i) => AppImage(
              image: photos[i],
              width: double.infinity,
              fit: BoxFit.cover,
              fallbackIcon: Icons.store,
              fallbackSize: 48),
        ),
        Positioned(
          bottom: 10,
          left: 0,
          right: 0,
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: List.generate(
              photos.length,
              (i) => Container(
                width: _page == i ? 16 : 6,
                height: 6,
                margin: const EdgeInsets.symmetric(horizontal: 2),
                decoration: BoxDecoration(
                  color: _page == i
                      ? Colors.white
                      : Colors.white.withValues(alpha: 0.5),
                  borderRadius: BorderRadius.circular(3),
                ),
              ),
            ),
          ),
        ),
      ],
    );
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
