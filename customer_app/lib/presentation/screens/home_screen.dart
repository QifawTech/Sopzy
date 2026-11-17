import '../../core/widgets/toast.dart';
import 'package:geolocator/geolocator.dart';
import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_svg/flutter_svg.dart';
import '../../core/config/multi_store_config.dart';
import '../../core/config/veg_preference.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/app_image.dart';
import '../../data/datasources/remote_datasources.dart';
import '../../data/models/models.dart';
import '../../domain/entities/entities.dart';
import '../../domain/usecases/usecases.dart';
import '../blocs/auth/auth_bloc.dart';
import '../blocs/cart/cart_bloc.dart';
import '../blocs/home/home_bloc.dart';
import '../blocs/home/home_prefetch.dart';
import '../blocs/order/order_bloc.dart';
import '../widgets/voice_agent_launcher.dart';
import '../blocs/wishlist/wishlist_store.dart';
import 'store_screen.dart';
import 'cart_screen.dart';
import 'hall_screen.dart';
import '../widgets/add_to_cart_button.dart';
import '../widgets/veg_mark.dart';
import '../widgets/rating_badge.dart';
import '../widgets/wishlist_heart.dart';
import '../widgets/popup_ad_dialog.dart';
import 'search_screen.dart';
import 'orders_screen.dart';
import 'profile_screen.dart';
import 'item_detail_screen.dart';
import 'wishlist_screen.dart';
import 'location_screen.dart';
import '../../core/config/location_prefs.dart';

const _kGreen = Color(0xFF1FA64B);
// Soft warm page tint behind the home tab (cards stay white and pop on it).
const _kHomeBg = Color(0xFFFFF8F4);
const _kSoftShadow = [
  BoxShadow(color: Color(0x1A000000), blurRadius: 14, offset: Offset(0, 4)),
];

class HomeScreen extends StatelessWidget {
  final String initialProfileImage;
  const HomeScreen({super.key, this.initialProfileImage = ''});

  @override
  Widget build(BuildContext context) {
    return MultiBlocProvider(
      providers: [
        BlocProvider(create: (_) => sl<AuthBloc>()),
        BlocProvider(create: (_) => sl<OrderBloc>()),
      ],
      child: _HomeShell(initialProfileImage: initialProfileImage),
    );
  }
}

class _FilterHeader extends SliverPersistentHeaderDelegate {
  final double height;
  final Widget child;
  const _FilterHeader({required this.height, required this.child});

  @override
  Widget build(
      BuildContext context,
      double shrinkOffset,
      bool overlapsContent,
      ) => SizedBox.expand(
    child: Material(
      color: _kHomeBg,
      elevation: overlapsContent ? 4 : 0,
      shadowColor: Colors.black26,
      child: child,
    ),
  );

  @override
  double get maxExtent => height;

  @override
  double get minExtent => height;

  @override
  bool shouldRebuild(covariant _FilterHeader old) => true;
}

class _HomeShell extends StatefulWidget {
  final String initialProfileImage;
  const _HomeShell({this.initialProfileImage = ''});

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
  late String _profileImage = widget.initialProfileImage;
  String _profileName = '';
  String _profileId = '';
  String _deliveryAddress = '';
  String _deliverySubtitle = '';
  String _deliveryLabel = '';
  bool _showLocationGate = false;
  bool _permissionGranted = false;
  List<String> _homeCategories = [];
  String _selectedCategory = 'All';
  String _quickFilter = 'All';
  // Drives the scrolling colour glow behind the home tab.
  final _homeScroll = ScrollController();

  @override
  void dispose() {
    _homeScroll.dispose();
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    final homeBloc = context.read<HomeBloc>();
    if (homeBloc.state is HomeInitial || homeBloc.state is HomeError) {
      homeBloc.add(HomeLoadRequested());
    }
    unawaited(MultiStoreConfig.load());
    final prefetched = HomeExtrasPrefetch.instance.data;
    if (prefetched != null) {
      _applyExtras(prefetched);
      unawaited(_checkLocation());
    } else {
      unawaited(_loadHomeExtras());
    }
    unawaited(_refreshProfile());
    sl<WishlistStore>().load();
    unawaited(_showPopupAdWhenHomeReady());
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    precacheImage(const AssetImage('assets/img.png'), context);
  }

  Future<void> _loadHomeExtras({bool refresh = false}) async {
    final extras = refresh
        ? await HomeExtrasPrefetch.instance.refresh()
        : await HomeExtrasPrefetch.instance.load();
    if (!mounted) return;
    setState(() => _applyExtras(extras));
    await _checkLocation();
  }

  Future<void> _refreshProfile() async {
    try {
      final profile = await sl<GetProfile>().call();
      if (!mounted) return;
      final image = profile.profileImage ?? '';
      setState(() {
        _profileImage = image;
        _profileName = profile.name ?? '';
        _profileId = profile.id;
      });
    } catch (_) {}
  }

  void _applyExtras(HomeExtras extras) {
    _banners = extras.banners;
    final combos = extras.combos;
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
    _homeCategories = extras.homeCategories;
    _globalCats = extras.globalCategories;
  }

  Future<void> _showPopupAdWhenHomeReady() async {
    await Future<void>.delayed(const Duration(seconds: 2));
    var tries = 0;
    while (mounted && !(ModalRoute.of(context)?.isCurrent ?? false)) {
      if (++tries > 120) return;
      await Future<void>.delayed(const Duration(milliseconds: 500));
    }
    if (!mounted) return;
    await showPopupAdIfNeeded(context);
  }

  Future<void> _checkLocation() async {
    try {
      final addr = await LocationPrefs.address();
      final sub = await LocationPrefs.subtitle();
      final lbl = await LocationPrefs.label();
      if (mounted) {
        setState(() {
          _deliveryAddress = addr ?? '';
          _deliverySubtitle = sub ?? '';
          _deliveryLabel = lbl ?? '';
        });
      }
      final perm = await Geolocator.checkPermission();
      final hasPerm =
          perm == LocationPermission.whileInUse ||
              perm == LocationPermission.always;
      if (!hasPerm && (addr ?? '').isEmpty) {
        if (mounted) {
          setState(() => _showLocationGate = true);
          WidgetsBinding.instance.addPostFrameCallback(
                (_) => _showLocationSheet(),
          );
        }
      }
    } catch (_) {}
  }

  bool _gateShown = false;

  Future<void> _refreshAddress() async {
    try {
      final a = await LocationPrefs.address();
      final sub = await LocationPrefs.subtitle();
      final lbl = await LocationPrefs.label();
      if (!mounted) return;
      setState(() {
        _deliveryAddress = a ?? '';
        _deliverySubtitle = sub ?? '';
        _deliveryLabel = lbl ?? '';
      });
    } catch (_) {}
  }

  Future<void> _openLocationScreen() async {
    if (!mounted) return;
    await Navigator.of(
      context,
    ).push(MaterialPageRoute(builder: (_) => const LocationScreen()));
    await _refreshAddress();
  }

  /// Asks for the location permission. Returns true when it is granted.
  Future<bool> _requestLocationPermission() async {
    var perm = await Geolocator.checkPermission();
    if (perm == LocationPermission.denied) {
      perm = await Geolocator.requestPermission();
    }
    if (perm == LocationPermission.deniedForever) {
      // System dialog will not show again. Send them to app settings.
      await Geolocator.openAppSettings();
      return false;
    }
    final ok =
        perm == LocationPermission.whileInUse ||
            perm == LocationPermission.always;
    if (ok && mounted) setState(() => _permissionGranted = true);
    return ok;
  }

  /// Bottom drawer: "Location Permission is Off" + Grant / Enter manually.
  /// Shown once per app open, only when there is no permission and no address.
  void _showLocationSheet() {
    if (_gateShown || !mounted || _permissionGranted) return;
    if (_deliveryAddress.isNotEmpty) return;
    _gateShown = true;
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.transparent,
      // Must choose one option: no tap-outside, swipe or back to close.
      isDismissible: false,
      enableDrag: false,
      builder: (ctx) => PopScope(
        canPop: false,
        child: _LocationSheet(
          onGrant: () async {
            final ok = await _requestLocationPermission();
            if (!ok) return;
            if (ctx.mounted) Navigator.of(ctx).pop();
            await _openLocationScreen();
          },
          onManual: () {
            Navigator.of(ctx).pop();
            _openLocationScreen();
          },
        ),
      ),
    );
  }

  // ---- Fly-to-cart animation ----
  final _bagKey = GlobalKey();
  int _bagBump = 0;

  Offset _bagCenter() {
    final box = _bagKey.currentContext?.findRenderObject() as RenderBox?;
    if (box == null || !box.attached) {
      final size = MediaQuery.of(context).size;
      return Offset(size.width * 0.1, size.height - 110);
    }
    return box.localToGlobal(box.size.center(Offset.zero));
  }

  /// Runs when the cart count goes up (plain add, or after variant / add-on
  /// choice). If a full page is open on top, waits until home is visible.
  Future<void> _onCartGrew() async {
    var tries = 0;
    while (mounted && !(ModalRoute.of(context)?.isCurrent ?? true)) {
      if (++tries > 40) return;
      await Future.delayed(const Duration(milliseconds: 250));
    }
    if (!mounted) return;
    await WidgetsBinding.instance.endOfFrame; // let the bar mount first
    if (!mounted) return;
    final size = MediaQuery.of(context).size;
    final from = _FlyOrigin.pos ?? Offset(size.width / 2, size.height * 0.6);
    final image = _FlyOrigin.image;
    _FlyOrigin.pos = null;
    _FlyOrigin.image = null;
    late OverlayEntry entry;
    entry = OverlayEntry(
      builder: (_) => _FlyDot(
        from: from,
        image: image,
        target: _bagCenter,
        onDone: () {
          entry.remove();
          if (mounted) setState(() => _bagBump++);
          AudioPlayer().play(AssetSource('sounds/added_to_cart.wav'));
        },
      ),
    );
    Overlay.of(context).insert(entry);
    AudioPlayer()
      ..setVolume(0.05)
      ..play(AssetSource('sounds/whoosh-soft.wav'));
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
    isVeg: m.isVeg,
    rating: m.rating,
    ratingCount: m.ratingCount,
    freeDelivery: m.freeDelivery,
    discountPercent: m.discountPercent,
    offerType: m.offerType,
    bogoBuyX: m.bogoBuyX,
    bogoGetY: m.bogoGetY,
    variants: m.variants
        .map((v) => ItemOption(name: v.name, price: v.price))
        .toList(),
    addOns: m.addOns
        .map((a) => ItemOption(name: a.name, price: a.price))
        .toList(),
  );

  List<MenuItem> _filteredCombos() {
    if (_selectedCategory == 'All') return _combos;
    return _combos
        .where(
          (c) =>
      (_catNameByItem[c.id] ?? '').toLowerCase() ==
          _selectedCategory.toLowerCase(),
    )
        .toList();
  }

  void _openCart(CartState cart) {
    final first = cart.lines.isEmpty ? null : cart.lines.first;
    if (first != null && first.storeId.isEmpty) {
      showAppToast(context, 'Open the store to checkout');
      return;
    }
    final store = first == null
        ? Store(id: '', name: 'Your cart', storeId: '', type: 'restaurant')
        : Store(
      id: first.storeId,
      name: first.storeName ?? 'Store',
      storeId: '',
      type: first.storeType ?? 'restaurant',
      logo: first.storeLogo,
    );
    Navigator.of(
      context,
    ).push(MaterialPageRoute(builder: (_) => CartScreen(store: store)));
  }

  Widget _floatingCartBar(CartState cart) {
    final count = cart.count;
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
      child: Container(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(14),
          gradient: const LinearGradient(
            begin: Alignment.centerLeft,
            end: Alignment.centerRight,
            colors: [AppColors.navy, Color(0xFF2E3340)],
          ),
          border: Border.all(color: Colors.white.withValues(alpha: 0.10)),
          boxShadow: [
            BoxShadow(
              color: AppColors.coral.withValues(alpha: 0.25),
              blurRadius: 14,
              offset: const Offset(0, 5),
            ),
          ],
        ),
        child: Material(
          color: Colors.transparent,
          borderRadius: BorderRadius.circular(14),
          child: InkWell(
            borderRadius: BorderRadius.circular(14),
            onTap: () => _openCart(cart),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(6, 5, 5, 5),
              child: Row(
                children: [
                  TweenAnimationBuilder<double>(
                    key: ValueKey(_bagBump),
                    tween: Tween(begin: 0, end: 1),
                    duration: const Duration(milliseconds: 380),
                    builder: (_, t, child) => Transform.scale(
                      scale: 1 + 0.4 * math.sin(math.pi * t),
                      child: child,
                    ),
                    child: Container(
                      key: _bagKey,
                      width: 28,
                      height: 28,
                      decoration: const BoxDecoration(
                        shape: BoxShape.circle,
                        color: AppColors.coral,
                      ),
                      child: const Icon(
                        Icons.shopping_bag_rounded,
                        color: Colors.white,
                        size: 15,
                      ),
                    ),
                  ),
                  const SizedBox(width: 9),
                  Text(
                    '$count item${count == 1 ? '' : 's'}',
                    style: TextStyle(
                      color: Colors.white.withValues(alpha: 0.75),
                      fontSize: 11.5,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  Container(
                    width: 1,
                    height: 12,
                    margin: const EdgeInsets.symmetric(horizontal: 8),
                    color: Colors.white.withValues(alpha: 0.25),
                  ),
                  Text(
                    '₹${cart.total.toStringAsFixed(0)}',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 13,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const Spacer(),
                  Container(
                    height: 28,
                    padding: const EdgeInsets.only(left: 11, right: 3),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Text(
                          'View Cart',
                          style: TextStyle(
                            color: AppColors.navy,
                            fontSize: 11.5,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(width: 5),
                        Container(
                          width: 20,
                          height: 20,
                          decoration: const BoxDecoration(
                            shape: BoxShape.circle,
                            color: AppColors.coral,
                          ),
                          child: const Icon(
                            Icons.arrow_forward_rounded,
                            color: Colors.white,
                            size: 13,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return BlocListener<CartBloc, CartState>(
      listenWhen: (p, c) => c.count > p.count,
      listener: (_, __) => _onCartGrew(),
      child: Scaffold(
        // Only the home tab gets the warm tint. Other tabs keep their own look.
        backgroundColor: _tabIndex == 0 ? _kHomeBg : null,
        body: Stack(
          children: [
            if (_tabIndex == 0) _homeHero(),
            SafeArea(
              child: IndexedStack(
                index: _tabIndex,
                children: [
                  _buildHomeTab(context),
                  const OrdersScreen(),
                  const WishlistScreen(),
                  const ProfileScreen(),
                ],
              ),
            ),
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: BlocBuilder<CartBloc, CartState>(
                builder: (context, cart) => Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (cart.lines.isNotEmpty)
                      _SlideIn(child: _floatingCartBar(cart)),
                    SafeArea(
                      top: false,
                      minimum: const EdgeInsets.fromLTRB(12, 0, 12, 8),
                      child: Container(
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(24),
                          boxShadow: const [
                            BoxShadow(
                              color: Color(0x22000000),
                              blurRadius: 16,
                              offset: Offset(0, 4),
                            ),
                          ],
                        ),
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(24),
                          child: Container(
                            color: AppColors.white,
                            padding: const EdgeInsets.symmetric(
                              horizontal: 10,
                              vertical: 8,
                            ),
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.spaceAround,
                              children: [
                                _navItem(0, Icons.home_rounded, 'Home'),
                                _navItem(1, Icons.receipt_long_rounded, 'Orders'),
                                _navItem(2, Icons.favorite_border_rounded, 'Wishlist'),
                                _navItem(3, Icons.person_outline_rounded, 'Profile'),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            if (_tabIndex == 0)
              BlocBuilder<CartBloc, CartState>(
                builder: (context, cart) => AnimatedPositioned(
                  duration: const Duration(milliseconds: 250),
                  curve: Curves.easeOut,
                  right: 14,
                  bottom: cart.lines.isNotEmpty ? 128 : 74,
                  child: VoiceAgentLauncher(
                    customerName: _profileName,
                    customerId: _profileId,
                    onOpenShop: (slug) => _openDiscoveredShop(context, slug),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  void _onNavTap(int index) {
    setState(() => _tabIndex = index);
    if (index == 0) {
      unawaited(_refreshProfile());
    } else if (index == 1) {
      context.read<OrderBloc>().add(MyOrdersRequested());
    } else if (index == 2) {
      sl<WishlistStore>().load();
      requestWishlistReload();
    } else if (index == 3) {
      context.read<AuthBloc>().add(AuthCheckRequested());
    }
  }

  Widget _navItem(int i, IconData icon, String label) {
    final sel = _tabIndex == i;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () => _onNavTap(i),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 220),
        curve: Curves.easeOut,
        height: 40,
        padding: EdgeInsets.symmetric(horizontal: sel ? 14 : 12),
        decoration: BoxDecoration(
          color: sel ? AppColors.coral : Colors.transparent,
          borderRadius: BorderRadius.circular(20),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 21, color: sel ? Colors.white : AppColors.subtle),
            if (sel) ...[
              const SizedBox(width: 6),
              Text(
                label,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _glow(double size, Color c, double a) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(
      shape: BoxShape.circle,
      gradient: RadialGradient(
        colors: [
          c.withValues(alpha: a),
          c.withValues(alpha: 0),
        ],
      ),
    ),
  );

  /// Soft coral wash + warm glows at the top of the home tab.
  /// Scrolls up with the content, so it feels like part of the page.
  Widget _homeHero() {
    const h = 400.0;
    return Positioned(
      top: 0,
      left: 0,
      right: 0,
      height: h,
      child: IgnorePointer(
        child: AnimatedBuilder(
          animation: _homeScroll,
          builder: (_, child) {
            final off = _homeScroll.hasClients ? _homeScroll.offset : 0.0;
            return Transform.translate(
              offset: Offset(0, -off.clamp(0.0, h).toDouble()),
              child: child,
            );
          },
          child: Stack(
            clipBehavior: Clip.none,
            children: [
              Positioned.fill(
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      colors: [
                        AppColors.coral.withValues(alpha: 0.26),
                        AppColors.coral.withValues(alpha: 0.10),
                        AppColors.coral.withValues(alpha: 0),
                      ],
                    ),
                  ),
                ),
              ),
              Positioned(
                right: -70,
                top: -60,
                child: _glow(240, const Color(0xFFFFC857), 0.40),
              ),
              Positioned(
                left: -80,
                top: 110,
                child: _glow(210, AppColors.coral, 0.16),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _sectionTitle(String text) => Text(
    text,
    style: const TextStyle(
      fontSize: 18,
      fontWeight: FontWeight.w800,
      color: AppColors.navy,
    ),
  );

  Widget _quickChip(String f) {
    final sel = _quickFilter == f;
    final icon = f == 'Combos'
        ? Icons.fastfood_outlined
        : f == 'Offers'
        ? Icons.local_offer_outlined
        : f == 'Free delivery'
        ? Icons.delivery_dining_outlined
        : f == 'Top Rated'
        ? Icons.star_outline_rounded
        : null;
    final vegMark = f == 'Veg'
        ? true
        : f == 'Non-veg'
        ? false
        : null;
    final color = sel ? AppColors.coral : AppColors.navy;
    return Padding(
      padding: const EdgeInsets.only(right: 8),
      child: GestureDetector(
        onTap: () {
          setState(() => _quickFilter = f);
          _reloadPopular();
        },
        child: Container(
          height: 34,
          padding: const EdgeInsets.symmetric(horizontal: 10),
          decoration: BoxDecoration(
            color: sel
                ? AppColors.coral.withValues(alpha: 0.10)
                : AppColors.white,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(
              color: sel ? AppColors.coral : AppColors.cardBorder,
            ),
            boxShadow: sel
                ? null
                : const [
              BoxShadow(
                color: Color(0x14000000),
                blurRadius: 6,
                offset: Offset(0, 2),
              ),
            ],
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (vegMark != null) ...[
                VegMark(isVeg: vegMark, size: 13),
                const SizedBox(width: 5),
              ] else if (icon != null) ...[
                Icon(icon, size: 15, color: color),
                const SizedBox(width: 5),
              ],
              Text(
                f,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: sel ? FontWeight.w700 : FontWeight.w600,
                  color: color,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _setVeg(String v) {
    if (VegPreference.value == v) return;
    VegPreference.set(v);
    context.read<HomeBloc>().add(HomeLoadRequested());
    setState(() {});
    _reloadPopular();
  }

  /// Realistic 3-position switch: Veg | All | Non-veg.
  /// A round thumb slides along a pill track. Tap or drag to change.
  Widget _vegToggle() {
    const slot = 24.0; // thumb size too
    const pad = 2.0;
    const h = 28.0;
    const w = slot * 3 + pad * 2;
    final states = [
      VegPreference.veg,
      VegPreference.both,
      VegPreference.nonveg,
    ];
    final found = states.indexOf(VegPreference.value);
    final idx = found == -1 ? 1 : found;
    final accent = idx == 0
        ? _kGreen
        : idx == 2
        ? AppColors.danger
        : AppColors.coral;

    Widget symbol(int i, Color color) {
      if (i == 1) {
        return Text(
          'ALL',
          style: TextStyle(
            fontSize: 8,
            fontWeight: FontWeight.w900,
            color: color,
          ),
        );
      }
      return VegMark(isVeg: i == 0, size: 12);
    }

    void pick(double dx) {
      final i = ((dx - pad) / slot).floor().clamp(0, 2).toInt();
      if (i == idx) return;
      HapticFeedback.selectionClick();
      _setVeg(states[i]);
    }

    return Semantics(
      label: 'Food preference',
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapUp: (d) => pick(d.localPosition.dx),
        onHorizontalDragUpdate: (d) => pick(d.localPosition.dx),
        child: SizedBox(
          width: w,
          height: h,
          child: Stack(
            children: [
              // Track.
              Positioned.fill(
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 250),
                  decoration: BoxDecoration(
                    color: accent.withValues(alpha: 0.10),
                    borderRadius: BorderRadius.circular(h / 2),
                    border: Border.all(
                      color: accent.withValues(alpha: 0.5),
                      width: 1,
                    ),
                  ),
                ),
              ),
              // Faint symbols on the track. The one under the thumb hides.
              Positioned(
                left: pad,
                top: 0,
                bottom: 0,
                child: Row(
                  children: [
                    for (var i = 0; i < 3; i++)
                      SizedBox(
                        width: slot,
                        child: Center(
                          child: AnimatedOpacity(
                            duration: const Duration(milliseconds: 200),
                            opacity: i == idx ? 0 : 0.6,
                            child: symbol(i, AppColors.subtle),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              // Sliding thumb.
              AnimatedPositioned(
                duration: const Duration(milliseconds: 260),
                curve: Curves.easeOutCubic,
                left: pad + idx * slot,
                top: pad,
                width: slot,
                height: slot,
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 250),
                  decoration: BoxDecoration(
                    color: AppColors.white,
                    shape: BoxShape.circle,
                    border: Border.all(color: accent, width: 1.4),
                    boxShadow: const [
                      BoxShadow(
                        color: Color(0x33000000),
                        blurRadius: 4,
                        offset: Offset(0, 1),
                      ),
                    ],
                  ),
                  child: Center(
                    child: AnimatedSwitcher(
                      duration: const Duration(milliseconds: 180),
                      transitionBuilder: (c, a) => ScaleTransition(
                        scale: a,
                        child: FadeTransition(opacity: a, child: c),
                      ),
                      child: KeyedSubtree(
                        key: ValueKey(idx),
                        child: symbol(idx, accent),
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

  Widget _buildHomeTab(BuildContext context) {
    // Five food circles fit the width, like Swiggy. No sideways scroll.
    final circleD = (MediaQuery.of(context).size.width - 16 - 20) / 5;
    final popularW = (MediaQuery.of(context).size.width - 46) / 3;
    return RefreshIndicator(
      color: AppColors.coral,
      onRefresh: () async {
        context.read<HomeBloc>().add(HomeLoadRequested());
        await Future.wait([_loadHomeExtras(refresh: true), _refreshProfile()]);
      },
      child: CustomScrollView(
        controller: _homeScroll,
        slivers: [
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
              child: _CustomerHomeHeader(
                profileImage: _profileImage,
                onProfileTap: () => setState(() => _tabIndex = 3),
              ),
            ),
          ),
          // 1. Location (area bold + chevron, address below).
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
              child: Row(
                children: [
                  Expanded(
                    child: GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      onTap: () => Navigator.of(context)
                          .push(
                        MaterialPageRoute(
                          builder: (_) => const LocationScreen(),
                        ),
                      )
                          .then((_) async {
                        try {
                          final a = await LocationPrefs.address();
                          final s = await LocationPrefs.subtitle();
                          final l = await LocationPrefs.label();
                          if (!mounted) return;
                          setState(() {
                            _deliveryAddress = a ?? '';
                            _deliverySubtitle = s ?? '';
                            _deliveryLabel = l ?? '';
                          });
                        } catch (_) {}
                      }),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Flexible(
                                child: Text(
                                  _deliveryLabel.isNotEmpty
                                      ? _deliveryLabel
                                      : (_deliveryAddress.isNotEmpty
                                      ? _deliveryAddress
                                      : 'Select delivery address'),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontSize: 17,
                                    height: 1.2,
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.navy,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 2),
                              const Icon(
                                Icons.chevron_right_rounded,
                                color: AppColors.navy,
                                size: 20,
                              ),
                            ],
                          ),
                          const SizedBox(height: 2),
                          Text(
                            _deliverySubtitle.isNotEmpty
                                ? _deliverySubtitle
                                : (_deliveryAddress.isNotEmpty
                                ? _deliveryAddress
                                : 'What are you craving today?'),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w500,
                              color: AppColors.subtle,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
          SliverToBoxAdapter(
            child: const Padding(
              padding: EdgeInsets.only(top: 18),
              child: _CustomerHomeHero(),
            ),
          ),
          // 2. Logo, full width. Grey box holds size while decoding.
          // SliverToBoxAdapter(
          //   child: Padding(
          //     padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
          //     child: AspectRatio(
          //       aspectRatio: 3 / 2,
          //       child: Container(
          //         decoration: BoxDecoration(
          //           color: AppColors.mutedBg,
          //           borderRadius: BorderRadius.circular(16),
          //         ),
          //         clipBehavior: Clip.antiAlias,
          //         child: Image.asset(
          //           'assets/img.png',
          //           width: double.infinity,
          //           height: double.infinity,
          //           fit: BoxFit.cover,
          //           errorBuilder: (_, __, ___) => const Center(
          //             child: Text('Sopzy',
          //                 style: TextStyle(
          //                     fontSize: 28,
          //                     fontWeight: FontWeight.w800,
          //                     color: AppColors.coral)),
          //           ),
          //         ),
          //       ),
          //     ),
          //   ),
          // ),
          // 3. Search bar + Veg / ALL / Non-Veg toggle.
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
              child: Row(
                children: [
                  Expanded(
                    child: GestureDetector(
                      onTap: () => Navigator.of(context).push(
                        MaterialPageRoute(builder: (_) => const SearchScreen()),
                      ),
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 9,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.white,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: AppColors.cardBorder),
                          boxShadow: const [
                            BoxShadow(
                              color: Color(0x14000000),
                              blurRadius: 10,
                              offset: Offset(0, 3),
                            ),
                          ],
                        ),
                        child: const Row(
                          children: [
                            Icon(Icons.search, color: AppColors.coral),
                            SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                'Search restaurants, dishes...',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  color: AppColors.subtle,
                                  fontSize: 14,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  _vegToggle(),
                ],
              ),
            ),
          ),
          // 4. Banner carousel (same size as store banner: 170).
          // Own widget so swipe redraws banner only, not full screen.
          if (_banners.isNotEmpty)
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
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 14, 16, 6),
                child: _sectionTitle("What's on your mind?"),
              ),
            ),
          // 5b. Sticky food filters: five circles + quick chips pin on scroll.
          if (_globalCats.isNotEmpty || _homeCategories.isNotEmpty)
            SliverPersistentHeader(
              pinned: true,
              delegate: _FilterHeader(
                height: circleD + 30 + 56,
                child: Container(
                  color: _kHomeBg,
                  child: Column(
                    children: [
                      SizedBox(
                        height: circleD + 30,
                        child: Builder(
                          builder: (context) {
                            final cats =
                            (_globalCats.isNotEmpty
                                ? _globalCats
                                .map((c) => (c.name, c.image))
                                .toList()
                                : _homeCategories
                                .map((c) => (c, null))
                                .toList())
                                .take(5)
                                .toList();
                            return Row(
                              mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                              children: [
                                for (final cat in cats)
                                  _catCircle(
                                    label: cat.$1,
                                    image: cat.$2,
                                    size: circleD,
                                    selected: _selectedCategory == cat.$1,
                                    onTap: () => _selectCategory(
                                      _selectedCategory == cat.$1
                                          ? 'All'
                                          : cat.$1,
                                    ),
                                  ),
                              ],
                            );
                          },
                        ),
                      ),
                      SizedBox(
                        height: 56,
                        child: ListView(
                          scrollDirection: Axis.horizontal,
                          padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
                          children: [
                            for (final f in const [
                              'All',
                              'Combos',
                              'Offers',
                              'Free delivery',
                              'Top Rated',
                            ])
                              _quickChip(f),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          // 6. Popular near you. Every filter runs on the server.
          if (_selectedCategory == 'All'
              ? _filteredCombos().isNotEmpty
              : (_catLoading || _catItems.isNotEmpty))
            SliverToBoxAdapter(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 6),
                    child: _sectionTitle(
                      _selectedCategory == 'All'
                          ? 'Popular near you'
                          : '$_selectedCategory near you',
                    ),
                  ),
                  if (_catLoading)
                    SizedBox(
                      height: popularW + 98,
                      child: ListView.builder(
                        scrollDirection: Axis.horizontal,
                        padding: const EdgeInsets.fromLTRB(16, 4, 16, 14),
                        itemCount: 5,
                        itemBuilder: (_, __) => Container(
                          width: popularW,
                          margin: const EdgeInsets.only(right: 10),
                          decoration: BoxDecoration(
                            color: AppColors.mutedBg,
                            borderRadius: BorderRadius.circular(14),
                          ),
                        ),
                      ),
                    )
                  else
                    SizedBox(
                      height: popularW + 98,
                      child: Builder(
                        builder: (context) {
                          final list = _selectedCategory == 'All'
                              ? _filteredCombos()
                              : _catItems;
                          return ListView.builder(
                            scrollDirection: Axis.horizontal,
                            padding: const EdgeInsets.fromLTRB(16, 4, 16, 14),
                            itemCount: list.length,
                            itemBuilder: (context, i) => homeComboCard(
                              context,
                              list[i],
                              _comboIds,
                              _storeLogoByItem[list[i].id] ?? '',
                              popularW,
                            ),
                          );
                        },
                      ),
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
                      child: CircularProgressIndicator(color: AppColors.coral),
                    ),
                  );
                }
                if (state is HomeError) {
                  return Padding(
                    padding: const EdgeInsets.all(24),
                    child: Center(child: Text(state.message)),
                  );
                }
                final allStores = state is HomeLoaded
                    ? state.stores
                    : const <Store>[];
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
                      .where(
                        (s) =>
                    withDish.contains(s.id) ||
                        withDish.contains(s.storeId),
                  )
                      .toList();
                }
                // Top Rated also sorts restaurants, best rating first.
                if (_quickFilter == 'Top Rated') {
                  stores = [...stores]
                    ..sort((a, b) {
                      final ra = a.rating ?? -1;
                      final rb = b.rating ?? -1;
                      if (ra != rb) return rb.compareTo(ra);
                      return (b.ratingCount ?? 0).compareTo(a.ratingCount ?? 0);
                    });
                }
                if (allStores.isEmpty) {
                  return const Padding(
                    padding: EdgeInsets.all(24),
                    child: Center(
                      child: Text(
                        'No stores available yet',
                        style: TextStyle(color: AppColors.subtle),
                      ),
                    ),
                  );
                }
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 8, 16, 10),
                      child: _sectionTitle(
                        '${stores.length} place${stores.length == 1 ? '' : 's'} near you',
                      ),
                    ),
                    for (final store in stores)
                      homeStoreBigCard(context, store, _catPhotosFor(store)),
                  ],
                );
              },
            ),
          ),
          const SliverToBoxAdapter(child: SizedBox(height: 160)),
        ],
      ),
    );
  }

  Widget _catCircle({
    required String label,
    required String? image,
    required double size,
    required bool selected,
    required VoidCallback onTap,
  }) {
    // Ring (3 gap + 2.5 border each side) stays the same size when
    // unselected so nothing shifts on tap.
    final inner = size - 11;
    return GestureDetector(
      onTap: onTap,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Stack(
            clipBehavior: Clip.none,
            children: [
              Container(
                width: size,
                height: size,
                padding: const EdgeInsets.all(3),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(
                    color: selected ? AppColors.coral : Colors.transparent,
                    width: 2.5,
                  ),
                ),
                child: Container(
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(14),
                    color: AppColors.mutedBg,
                    boxShadow: const [
                      BoxShadow(
                        color: Color(0x1F000000),
                        blurRadius: 6,
                        offset: Offset(0, 2),
                      ),
                    ],
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: image != null && image.isNotEmpty
                      ? AppImage(
                    image: image,
                    width: inner,
                    height: inner,
                    fit: BoxFit.cover,
                    fallbackIcon: Icons.fastfood,
                    fallbackSize: 28,
                  )
                      : Icon(
                    label == 'All'
                        ? Icons.check
                        : Icons.fastfood_outlined,
                    color: AppColors.coral,
                    size: 28,
                  ),
                ),
              ),
              if (selected)
                Positioned(
                  right: -2,
                  top: -2,
                  child: Container(
                    width: 22,
                    height: 22,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: AppColors.coral,
                      border: Border.all(color: Colors.white, width: 1.5),
                    ),
                    child: const Icon(
                      Icons.check,
                      color: Colors.white,
                      size: 13,
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 6),
          SizedBox(
            width: size + 4,
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 13,
                fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
                color: selected ? AppColors.coral : AppColors.subtle,
              ),
            ),
          ),
        ],
      ),
    );
  }

  String get _filterSlug {
    switch (_quickFilter) {
      case 'Combos':
        return 'combos';
      case 'Offers':
        return 'offers';
      case 'Free delivery':
        return 'free_delivery';
      case 'Top Rated':
        return 'top_rated';
      case 'Veg':
        return 'veg';
      case 'Non-veg':
        return 'nonveg';
      default:
        return 'all';
    }
  }

  Future<void> _selectCategory(String label) async {
    setState(() => _selectedCategory = label);
    await _reloadPopular();
  }

  Future<void> _reloadPopular() async {
    final ds = sl<StoreRemoteDataSource>();
    if (_selectedCategory == 'All') {
      try {
        final combos = await ds.getHomeCombos(
          filter: _filterSlug,
          veg: VegPreference.wire,
        );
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
      } catch (_) {
        // keeps last list
      }
      return;
    }
    setState(() {
      _catLoading = true;
      _catItems = [];
    });
    try {
      final models = await ds.getCategoryItems(
        _selectedCategory,
        filter: _filterSlug,
        veg: VegPreference.wire,
      );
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
            (c.store == s.id ||
                c.store == s.storeId ||
                c.hall == s.id ||
                c.hall == s.storeId))
          c.image!,
    ];
  }

  Future<void> _openBanner(BuildContext context, BannerModel banner) async {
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
        final models = await sl<StoreRemoteDataSource>().getMenuItems(
          match.storeId.isNotEmpty ? match.storeId : match.id,
        );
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
                storeId: match!.id,
              ),
            ),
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
              : StoreScreen(store: found),
        ),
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
            itemCount: widget.banners.length,
            onPageChanged: (i) => setState(() => _index = i),
            itemBuilder: (_, i) => _HomeBannerCard(
              banner: widget.banners[i],
              onOpen: widget.onOpen,
            ),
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
                      color: _index == i ? Colors.white : Colors.white54,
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
            borderRadius: BorderRadius.circular(16),
            color: AppColors.mutedBg,
          ),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(16),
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
                              const Icon(
                                Icons.store,
                                color: Colors.white,
                                size: 14,
                              ),
                            const SizedBox(width: 4),
                            Expanded(
                              child: Text(
                                banner.storeName!,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 12,
                                ),
                              ),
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
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      if ((banner.subtitle ?? '').isNotEmpty)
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
      ),
    );
  }
}

Widget homeComboCard(
    BuildContext context,
    MenuItem combo,
    Set<String> comboIds,
    String storeLogo,
    double cardWidth,
    ) {
  return GestureDetector(
    onTap: () => Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) =>
            ItemDetailScreen(item: combo, storeId: combo.store ?? ''),
      ),
    ),
    child: Container(
      width: cardWidth,
      margin: const EdgeInsets.only(right: 10),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(14),
        boxShadow: _kSoftShadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            height: cardWidth,
            child: Stack(
              fit: StackFit.expand,
              children: [
                ClipRRect(
                  borderRadius: const BorderRadius.vertical(
                    top: Radius.circular(14),
                  ),
                  child: AppImage(
                    image: combo.image,
                    fit: BoxFit.cover,
                    fallbackIcon: Icons.fastfood,
                  ),
                ),
                if (comboIds.contains(combo.id))
                  const Positioned(
                    left: 6,
                    top: 6,
                    child: _Tag(text: 'COMBO', color: AppColors.coral),
                  ),
                Positioned(
                  right: 2,
                  top: 2,
                  child: WishlistHeart(itemId: combo.id, size: 16),
                ),
                if (combo.rating != null)
                  Positioned(
                    left: 6,
                    bottom: 6,
                    child: RatingBadge(rating: combo.rating!, fontSize: 9),
                  ),
                if ((combo.store ?? combo.counterId ?? '').isNotEmpty)
                  Positioned(
                    right: 4,
                    bottom: 4,
                    child: Listener(
                      onPointerDown: (e) {
                        _FlyOrigin.pos = e.position;
                        _FlyOrigin.image = combo.image;
                      },
                      child: AddToCartButton(
                        item: combo,
                        storeId: combo.store ?? combo.counterId ?? '',
                        compact: true,
                      ),
                    ),
                  ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(6),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    VegMark(isVeg: combo.isVeg, size: 12),
                    const SizedBox(width: 4),
                    Expanded(
                      child: Text(
                        combo.name ?? '',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: AppColors.navy,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 2),
                Row(
                  children: [
                    if (storeLogo.isNotEmpty)
                      ClipOval(
                        child: AppImage(
                          image: storeLogo,
                          width: 13,
                          height: 13,
                          fit: BoxFit.cover,
                          fallbackIcon: Icons.store,
                          fallbackSize: 8,
                        ),
                      ),
                    if (storeLogo.isNotEmpty) const SizedBox(width: 3),
                    Expanded(
                      child: Text(
                        combo.storeName ?? '',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 10,
                          color: AppColors.subtle,
                        ),
                      ),
                    ),
                  ],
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
                            if (combo.discountPercent > 0)
                              Text(
                                '₹${combo.price.toStringAsFixed(0)}',
                                style: const TextStyle(
                                  fontSize: 10,
                                  color: AppColors.subtle,
                                  decoration: TextDecoration.lineThrough,
                                ),
                              ),
                            if (combo.discountPercent > 0)
                              const SizedBox(width: 4),
                            Text(
                              '₹${combo.effectivePrice.toStringAsFixed(0)}',
                              style: const TextStyle(
                                fontSize: 12,
                                color: AppColors.navy,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            if (combo.discountPercent > 0) ...[
                              const SizedBox(width: 3),
                              Text(
                                '${combo.discountPercent.toStringAsFixed(0)}% OFF',
                                style: const TextStyle(
                                  fontSize: 8,
                                  color: AppColors.coral,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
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

String _countText(int n) {
  if (n >= 1000) return '${(n / 1000).toStringAsFixed(1)}K+';
  return '$n';
}

/// Swiggy-style store card. Public name and signature unchanged.
Widget homeStoreBigCard(
    BuildContext context,
    Store store,
    List<String> catPhotos,
    ) => _StoreCard(store: store, catPhotos: catPhotos);

class _StoreCard extends StatefulWidget {
  final Store store;
  final List<String> catPhotos;
  const _StoreCard({required this.store, required this.catPhotos});

  @override
  State<_StoreCard> createState() => _StoreCardState();
}

class _StoreCardState extends State<_StoreCard> {
  Future<void> _toggleFav(BuildContext context, String storeId) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      final saved = await sl<WishlistStore>().toggleStore(storeId);
      showAppToast(
        context,
        saved ? 'Added to wishlist' : 'Removed from wishlist',
      );
    } catch (_) {
      showAppToast(context, 'Could not update wishlist');
    }
  }

  @override
  Widget build(BuildContext context) {
    final store = widget.store;
    final hasOff = store.maxOff != null && store.maxOff! > 0;

    final ratingText = store.rating == null
        ? ''
        : '${store.rating!.toStringAsFixed(1)}${store.ratingCount != null ? ' (${_countText(store.ratingCount!)})' : ''}';
    final addr = (store.address ?? '').trim();

    return GestureDetector(
      onTap: () => Navigator.of(context).push(
        MaterialPageRoute(
          builder: (_) => store.type == 'food_court'
              ? HallScreen(hall: store)
              : StoreScreen(store: store),
        ),
      ),
      child: Container(
        margin: const EdgeInsets.fromLTRB(16, 4, 16, 16),
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(20),
          boxShadow: _kSoftShadow,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
              height: 170,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  ClipRRect(
                    borderRadius: const BorderRadius.vertical(
                      top: Radius.circular(20),
                    ),
                    child: _StoreGallery(
                      key: ValueKey('${store.id}:${VegPreference.value}'),
                      store: store,
                      overridePhotos: widget.catPhotos,
                    ),
                  ),
                  // Soft dark fade so white offer text is readable.
                  Positioned(
                    left: 0,
                    right: 0,
                    bottom: 0,
                    height: 90,
                    child: IgnorePointer(
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                            colors: [
                              Colors.transparent,
                              Colors.black.withValues(alpha: 0.6),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                  // Heart, top right. Real wishlist now.
                  Positioned(
                    top: 10,
                    right: 12,
                    child: ListenableBuilder(
                      listenable: sl<WishlistStore>(),
                      builder: (context, _) {
                        final saved = sl<WishlistStore>().isStoreSaved(
                          store.id,
                        );
                        return GestureDetector(
                          behavior: HitTestBehavior.opaque,
                          onTap: () => _toggleFav(context, store.id),
                          child: Padding(
                            padding: const EdgeInsets.all(4),
                            child: Icon(
                              saved ? Icons.favorite : Icons.favorite_border,
                              color: saved ? AppColors.coral : Colors.white,
                              size: 28,
                              shadows: const [
                                Shadow(color: Colors.black38, blurRadius: 6),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                  ),
                  // Offer, bottom left.
                  if (hasOff)
                    Positioned(
                      left: 12,
                      bottom: 12,
                      child: Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.all(3),
                            decoration: BoxDecoration(
                              color: AppColors.coral,
                              borderRadius: BorderRadius.circular(6),
                            ),
                            child: const Icon(
                              Icons.percent,
                              color: Colors.white,
                              size: 13,
                            ),
                          ),
                          const SizedBox(width: 6),
                          Text(
                            '${store.maxOff}% OFF',
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 17,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ],
                      ),
                    ),
                  // ETA flag, bottom right.
                  if (store.prepEta != null)
                    Positioned(
                      right: 0,
                      bottom: 12,
                      child: Container(
                        padding: const EdgeInsets.fromLTRB(12, 5, 12, 5),
                        decoration: const BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.only(
                            topLeft: Radius.circular(10),
                            bottomLeft: Radius.circular(10),
                          ),
                        ),
                        child: IntrinsicWidth(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Text(
                                store.prepEta!,
                                maxLines: 1,
                                softWrap: false,
                                overflow: TextOverflow.visible,
                                style: const TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.navy,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Container(
                                height: 1.5,
                                color: const Color(0x33000000),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 12, 14, 14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          store.name,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 22,
                            fontWeight: FontWeight.w800,
                            color: AppColors.navy,
                          ),
                        ),
                      ),
                      if (store.pureVeg)
                        Container(
                          margin: const EdgeInsets.only(left: 8),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 3,
                          ),
                          decoration: BoxDecoration(
                            border: Border.all(color: _kGreen),
                            borderRadius: BorderRadius.circular(6),
                          ),
                          child: const Text(
                            'PURE VEG',
                            style: TextStyle(
                              color: _kGreen,
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 5),
                  Row(
                    children: [
                      if (store.rating != null) ...[
                        Container(
                          width: 18,
                          height: 18,
                          decoration: const BoxDecoration(
                            shape: BoxShape.circle,
                            color: _kGreen,
                          ),
                          child: const Icon(
                            Icons.star,
                            color: Colors.white,
                            size: 12,
                          ),
                        ),
                        const SizedBox(width: 6),
                      ],
                      Expanded(
                        child: Text(
                          [
                            if (ratingText.isNotEmpty) ratingText,
                            if (addr.isNotEmpty) addr,
                          ].join(' • '),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: AppColors.subtle,
                          ),
                        ),
                      ),
                    ],
                  ),
                  if (store.cuisines.isNotEmpty || store.forTwo != null) ...[
                    const SizedBox(height: 3),
                    Text(
                      [
                        if (store.cuisines.isNotEmpty)
                          store.cuisines.join(', '),
                        if (store.forTwo != null) '₹${store.forTwo} for two',
                      ].join(' • '),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 14,
                        color: AppColors.subtle,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _StoreGallery extends StatefulWidget {
  final Store store;
  final List<String> overridePhotos;
  const _StoreGallery({
    super.key,
    required this.store,
    this.overridePhotos = const [],
  });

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
            (_) => _startAutoSlide(_photos.length),
      );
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
        setState(() => _photos = widget.overridePhotos.take(5).toList());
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
        setState(() => _photos = widget.overridePhotos.take(5).toList());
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
            : widget.store.id,
        veg: VegPreference.wire,
      );
      // Late reply for an old shop, or category photos won: ignore.
      if (!mounted ||
          widget.store.id != wantId ||
          widget.overridePhotos.isNotEmpty)
        return;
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
        : [if ((widget.store.logo ?? '').isNotEmpty) widget.store.logo!];
    if (photos.isEmpty) {
      return Container(
        color: AppColors.mutedBg,
        child: const Center(
          child: Icon(Icons.store, color: AppColors.coral, size: 48),
        ),
      );
    }
    if (photos.length == 1) {
      return AppImage(
        image: photos.first,
        width: double.infinity,
        fit: BoxFit.cover,
        fallbackIcon: Icons.store,
        fallbackSize: 48,
      );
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
            fallbackSize: 48,
          ),
        ),
        // Dots at the top centre, like Swiggy.
        Positioned(
          top: 14,
          left: 0,
          right: 0,
          child: IgnorePointer(
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: List.generate(
                photos.length,
                    (i) => Container(
                  width: _page == i ? 8 : 6,
                  height: _page == i ? 8 : 6,
                  margin: const EdgeInsets.symmetric(horizontal: 2.5),
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: _page == i
                        ? Colors.white
                        : Colors.white.withValues(alpha: 0.55),
                  ),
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
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(5),
      ),
      child: Text(
        text,
        style: const TextStyle(
          color: Colors.white,
          fontSize: 9,
          fontWeight: FontWeight.w800,
        ),
      ),
    );
  }
}

ImageProvider? _homeAvatarImage(String raw) {
  if (raw.isEmpty) return null;
  try {
    if (raw.startsWith('data:image')) {
      return MemoryImage(base64Decode(raw.split(',').last));
    }
    return NetworkImage(raw);
  } catch (_) {
    return null;
  }
}

class _CustomerHomeHeader extends StatelessWidget {
  final String profileImage;
  final VoidCallback onProfileTap;
  const _CustomerHomeHeader({
    required this.profileImage,
    required this.onProfileTap,
  });

  @override
  Widget build(BuildContext context) {
    final avatar = _homeAvatarImage(profileImage);
    return Row(
      children: [
        Expanded(
          child: Align(
            alignment: Alignment.centerLeft,
            child: SvgPicture.asset(
              'assets/sopzy.svg',
              height: 34,
              fit: BoxFit.contain,
              semanticsLabel: 'Sopzy',
            ),
          ),
        ),
        GestureDetector(
          onTap: () => showAppToast(context, 'No new notifications'),
          child: Stack(
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: AppColors.white,
                  shape: BoxShape.circle,
                  border: Border.all(color: AppColors.cardBorder),
                ),
                child: const Icon(
                  Icons.notifications_none_rounded,
                  size: 21,
                  color: AppColors.navy,
                ),
              ),
              Positioned(
                right: 8,
                top: 8,
                child: Container(
                  width: 7,
                  height: 7,
                  decoration: BoxDecoration(
                    color: AppColors.danger,
                    shape: BoxShape.circle,
                    border: Border.all(color: AppColors.white, width: 1.4),
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(width: 10),
        GestureDetector(
          onTap: onProfileTap,
          child: Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(
              color: AppColors.white,
              shape: BoxShape.circle,
              border: Border.all(color: AppColors.cardBorder),
            ),
            child: ClipOval(
              child: avatar == null
                  ? const Icon(
                Icons.person_outline_rounded,
                size: 21,
                color: AppColors.coral,
              )
                  : Image(
                image: avatar,
                fit: BoxFit.cover,
                errorBuilder: (_, _, _) => const Icon(
                  Icons.person_outline_rounded,
                  size: 21,
                  color: AppColors.coral,
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _CustomerHomeHero extends StatelessWidget {
  const _CustomerHomeHero();

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 90,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Positioned(
            right: -30,
            top: -20,
            child: IgnorePointer(
              child: Image.asset(
                'assets/home_screen_top_delivery_image_.png',
                width: 250,
                fit: BoxFit.contain,
              ),
            ),
          ),
          const Padding(
            padding: EdgeInsets.only(left: 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Ready to',
                  style: TextStyle(
                    fontSize: 32,
                    height: 1.05,
                    fontWeight: FontWeight.w900,
                    letterSpacing: -1,
                    color: AppColors.navy,
                  ),
                ),
                Text.rich(
                  TextSpan(
                    children: [
                      TextSpan(
                        text: 'order',
                        style: TextStyle(
                          fontSize: 34,
                          height: 1.1,
                          fontWeight: FontWeight.w900,
                          letterSpacing: -1,
                          color: AppColors.coral,
                        ),
                      ),
                      TextSpan(
                        text: '?',
                        style: TextStyle(
                          fontSize: 34,
                          height: 1.1,
                          fontWeight: FontWeight.w900,
                          letterSpacing: -1,
                          color: AppColors.navy,
                        ),
                      ),
                    ],
                  ),
                ),
                SizedBox(height: 8),
                SizedBox(
                  width: 82,
                  child: Divider(
                    height: 6,
                    thickness: 6,
                    color: AppColors.coral,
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

/// Bottom drawer shown when location permission is off.
class _LocationSheet extends StatelessWidget {
  final Future<void> Function() onGrant;
  final VoidCallback onManual;
  const _LocationSheet({required this.onGrant, required this.onManual});

  static const _blueTop = Color(0xFF6FA2EE);
  static const _blueBottom = Color(0xFF4C80D8);

  Widget _bubble(double size, double alpha) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(
      shape: BoxShape.circle,
      color: Colors.white.withValues(alpha: alpha),
    ),
  );

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
      child: Material(
        color: AppColors.white,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            // Blue panel with soft decorative circles.
            Stack(
              children: [
                const Positioned.fill(
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                        colors: [_blueTop, _blueBottom],
                      ),
                    ),
                  ),
                ),
                Positioned(right: -30, top: -34, child: _bubble(120, 0.10)),
                Positioned(right: 50, bottom: -46, child: _bubble(90, 0.08)),
                Positioned(left: -24, bottom: -30, child: _bubble(70, 0.08)),
                SizedBox(
                  width: double.infinity,
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(20, 22, 20, 20),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Container(
                              width: 46,
                              height: 46,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: Colors.white.withValues(alpha: 0.22),
                                border: Border.all(
                                  color: Colors.white.withValues(alpha: 0.5),
                                  width: 1.2,
                                ),
                              ),
                              child: const Icon(
                                Icons.my_location_rounded,
                                color: Colors.white,
                                size: 24,
                              ),
                            ),
                            const SizedBox(width: 14),
                            const Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'Location Permission is Off',
                                    style: TextStyle(
                                      color: Colors.white,
                                      fontSize: 17,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                  SizedBox(height: 4),
                                  Text(
                                    'Granting location permission will ensure accurate address for delivery',
                                    style: TextStyle(
                                      color: Color(0xF2FFFFFF),
                                      fontSize: 12.5,
                                      height: 1.35,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 18),
                        GestureDetector(
                          onTap: onGrant,
                          child: Container(
                            width: double.infinity,
                            padding: const EdgeInsets.symmetric(vertical: 13),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(14),
                              boxShadow: const [
                                BoxShadow(
                                  color: Color(0x33000000),
                                  blurRadius: 10,
                                  offset: Offset(0, 4),
                                ),
                              ],
                            ),
                            child: const Row(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Icon(
                                  Icons.near_me_rounded,
                                  color: _blueBottom,
                                  size: 18,
                                ),
                                SizedBox(width: 8),
                                Text(
                                  'GRANT LOCATION ACCESS',
                                  style: TextStyle(
                                    color: _blueBottom,
                                    fontSize: 13.5,
                                    letterSpacing: 0.4,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
            // "or" divider + manual entry card.
            SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Row(
                      children: const [
                        Expanded(child: Divider(color: Color(0xFFE3E5E9))),
                        Padding(
                          padding: EdgeInsets.symmetric(horizontal: 12),
                          child: Text(
                            'OR',
                            style: TextStyle(
                              fontSize: 11,
                              letterSpacing: 1,
                              fontWeight: FontWeight.w700,
                              color: AppColors.subtle,
                            ),
                          ),
                        ),
                        Expanded(child: Divider(color: Color(0xFFE3E5E9))),
                      ],
                    ),
                    const SizedBox(height: 10),
                    GestureDetector(
                      onTap: onManual,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 12,
                        ),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: AppColors.cardBorder),
                        ),
                        child: Row(
                          children: [
                            Container(
                              width: 36,
                              height: 36,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: AppColors.coral.withValues(alpha: 0.10),
                              ),
                              child: const Icon(
                                Icons.search,
                                color: AppColors.coral,
                                size: 20,
                              ),
                            ),
                            const SizedBox(width: 12),
                            const Expanded(
                              child: Text(
                                'Enter Location Manually',
                                style: TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w600,
                                  color: AppColors.navy,
                                ),
                              ),
                            ),
                            const Icon(
                              Icons.chevron_right_rounded,
                              color: AppColors.subtle,
                              size: 22,
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Where the last ADD was pressed and which photo to fly.
class _FlyOrigin {
  static Offset? pos;
  static String? image;
}

/// Bar slides up the first time it appears.
class _SlideIn extends StatelessWidget {
  final Widget child;
  const _SlideIn({required this.child});

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
    tween: Tween(begin: 0, end: 1),
    duration: const Duration(milliseconds: 320),
    curve: Curves.easeOutCubic,
    builder: (_, v, c) => Opacity(
      opacity: v,
      child: Transform.translate(offset: Offset(0, 36 * (1 - v)), child: c),
    ),
    child: child,
  );
}

/// Round item photo that flies along a curve into the cart bag.
class _FlyDot extends StatefulWidget {
  final Offset from;
  final String? image;
  final Offset Function() target;
  final VoidCallback onDone;
  const _FlyDot({
    required this.from,
    required this.image,
    required this.target,
    required this.onDone,
  });

  @override
  State<_FlyDot> createState() => _FlyDotState();
}

class _FlyDotState extends State<_FlyDot> with SingleTickerProviderStateMixin {
  late final AnimationController _c;

  @override
  void initState() {
    super.initState();
    _c = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 620),
    );
    _c.addStatusListener((st) {
      if (st == AnimationStatus.completed) {
        WidgetsBinding.instance.addPostFrameCallback((_) => widget.onDone());
      }
    });
    _c.forward();
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _c,
      builder: (_, __) {
        final t = Curves.easeInOut.transform(_c.value);
        final a = widget.from;
        final b = widget.target();
        final ctrl = Offset((a.dx + b.dx) / 2, math.min(a.dy, b.dy) - 110);
        final u = 1 - t;
        final x = u * u * a.dx + 2 * u * t * ctrl.dx + t * t * b.dx;
        final y = u * u * a.dy + 2 * u * t * ctrl.dy + t * t * b.dy;
        final size = 46 * (1 - 0.6 * t);
        final op = t > 0.9 ? ((1 - t) * 10).clamp(0.0, 1.0) : 1.0;
        final img = widget.image;
        return Positioned(
          left: x - size / 2,
          top: y - size / 2,
          width: size,
          height: size,
          child: IgnorePointer(
            child: Opacity(
              opacity: op,
              child: Container(
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: AppColors.coral,
                  border: Border.all(color: Colors.white, width: 2),
                  boxShadow: const [
                    BoxShadow(
                      color: Color(0x55000000),
                      blurRadius: 8,
                      offset: Offset(0, 3),
                    ),
                  ],
                ),
                clipBehavior: Clip.antiAlias,
                child: img != null && img.isNotEmpty
                    ? AppImage(
                  image: img,
                  fit: BoxFit.cover,
                  fallbackIcon: Icons.fastfood,
                )
                    : const Icon(
                  Icons.shopping_bag_rounded,
                  color: Colors.white,
                  size: 18,
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}