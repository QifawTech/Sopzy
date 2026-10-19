import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/app_image.dart';
import '../../data/datasources/remote_datasources.dart';
import '../../data/models/models.dart';
import '../../domain/entities/entities.dart';
import '../blocs/cart/cart_bloc.dart';
import '../blocs/store/store_bloc.dart';
import '../widgets/voice_agent_launcher.dart';
import 'cart_screen.dart';
import 'item_detail_screen.dart';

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

class _StoreView extends StatefulWidget {
  final Store store;
  const _StoreView({required this.store});

  @override
  State<_StoreView> createState() => _StoreViewState();
}

class _StoreViewState extends State<_StoreView> {
  final _searchCtrl = TextEditingController();
  Timer? _debounce;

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
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      floatingActionButton: VoiceAgentLauncher(store: widget.store),
      appBar: AppBar(
        title: Text(widget.store.name),
        actions: [
          BlocBuilder<CartBloc, CartState>(
            builder: (context, cart) => Stack(
              alignment: Alignment.center,
              children: [
                IconButton(
                  icon: const Icon(Icons.shopping_cart),
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => CartScreen(store: widget.store)),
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
                          style: const TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.bold)),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
            child: Row(
              children: [
                const Icon(Icons.delivery_dining_outlined, size: 14, color: AppColors.coral),
                const SizedBox(width: 4),
                Text(widget.store.deliveryFromLine,
                    style: const TextStyle(color: AppColors.navy, fontSize: 12, fontWeight: FontWeight.w600)),
                if (widget.store.address != null) ...[
                  const SizedBox(width: 8),
                  const Icon(Icons.location_on, size: 14, color: AppColors.subtle),
                  const SizedBox(width: 4),
                  Expanded(child: Text(widget.store.address!, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: AppColors.subtle, fontSize: 12))),
                ],
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
            child: TextField(
              controller: _searchCtrl,
              onChanged: _onSearchChanged,
              decoration: InputDecoration(
                hintText: 'Search items in this store...',
                prefixIcon: const Icon(Icons.search, color: AppColors.subtle),
                suffixIcon: _searchCtrl.text.isNotEmpty
                    ? IconButton(
                        icon: const Icon(Icons.close),
                        onPressed: () {
                          _searchCtrl.clear();
                          context.read<StoreBloc>().add(StoreSearchRequested(''));
                        },
                      )
                    : null,
              ),
            ),
          ),
          Expanded(
            child: BlocBuilder<StoreBloc, StoreState>(
              builder: (context, state) {
                if (state is StoreLoading) {
                  // Grey placeholder cards on first open. Like Swiggy.
                  return ListView.builder(
                    padding: const EdgeInsets.all(12),
                    itemCount: 4,
                    itemBuilder: (_, _) => const _ItemCardSkeleton(),
                  );
                }
                if (state is StoreError) {
                  return Center(child: Text(state.message));
                }
                if (state is StoreLoaded) {
                  return Column(
                    children: [
                      _StoreBannerStrip(storeId: widget.store.id, items: state.items),
                      if (state.categories.isNotEmpty)
                        SizedBox(
                          height: 44,
                          child: ListView.builder(
                            scrollDirection: Axis.horizontal,
                            padding: const EdgeInsets.symmetric(horizontal: 12),
                            itemCount: state.categories.length + 1,
                            itemBuilder: (context, index) {
                              if (index == 0) {
                                final selected = state.selectedCategoryId == null;
                                return Padding(
                                  padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 8),
                                  child: ChoiceChip(
                                    label: const Text('All'),
                                    selected: selected,
                                    selectedColor: AppColors.coral,
                                    backgroundColor: AppColors.mutedBg,
                                    labelStyle: TextStyle(color: selected ? Colors.white : AppColors.navy),
                                    onSelected: (_) => context.read<StoreBloc>().add(const StoreCategorySelected(null)),
                                  ),
                                );
                              }
                              final category = state.categories[index - 1];
                              final selected = state.selectedCategoryId == category.id;
                              return Padding(
                                padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 8),
                                child: ChoiceChip(
                                  label: Text(category.name),
                                  selected: selected,
                                  selectedColor: AppColors.coral,
                                  backgroundColor: AppColors.mutedBg,
                                  labelStyle: TextStyle(color: selected ? Colors.white : AppColors.navy),
                                  onSelected: (_) => context.read<StoreBloc>().add(StoreCategorySelected(category.id)),
                                ),
                              );
                            },
                          ),
                        ),
                      Expanded(
                        child: state.items.isEmpty
                            ? const Center(child: Text('No items', style: TextStyle(color: AppColors.subtle)))
                            : GridView.builder(
                                padding: const EdgeInsets.all(12),
                                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                                  crossAxisCount: 2,
                                  childAspectRatio: 0.72,
                                  crossAxisSpacing: 12,
                                  mainAxisSpacing: 12,
                                ),
                                itemCount: state.items.length,
                                itemBuilder: (context, i) => _ItemCard(item: state.items[i], storeId: widget.store.id),
                              ),
                      ),
                    ],
                  );
                }
                return const SizedBox();
              },
            ),
          ),
        ],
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
      final items = await sl<StoreRemoteDataSource>().getStoreBanners(widget.storeId);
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
      MaterialPageRoute(builder: (_) => ItemDetailScreen(item: match!, storeId: widget.storeId)),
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
        _controller.animateToPage(next,
            duration: const Duration(milliseconds: 400), curve: Curves.easeInOut);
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
                child: _StoreBannerCard(banner: banner, onTap: () => widget.onOpen(banner)),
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
        decoration: BoxDecoration(borderRadius: BorderRadius.circular(14), color: AppColors.mutedBg),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(14),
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
                          colors: [Colors.transparent, Colors.black.withValues(alpha: 0.7)],
                        ),
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.all(12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisAlignment: MainAxisAlignment.end,
                        children: [
                          Text(banner.title,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w800)),
                          if (banner.subtitle != null && banner.subtitle!.isNotEmpty)
                            Text(banner.subtitle!,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(color: Colors.white70, fontSize: 12)),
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
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Row(
          children: [
            Container(
              width: 72,
              height: 72,
              decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(10)),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(height: 15, width: 140, decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(6))),
                  const SizedBox(height: 8),
                  Container(height: 12, width: double.infinity, decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(6))),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ItemCard extends StatelessWidget {
  final MenuItem item;
  final String storeId;
  const _ItemCard({required this.item, required this.storeId});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: () => Navigator.of(context).push(
          MaterialPageRoute(
              builder: (_) =>
                  ItemDetailScreen(item: item, storeId: storeId))),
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
                    child: item.image != null &&
                            item.image!.isNotEmpty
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
                  if (item.isCombo)
                    const Positioned(
                      left: 8,
                      top: 8,
                      child: _GridTag(
                          text: 'COMBO', color: AppColors.coral),
                    ),
                  if (item.discountPercent > 0)
                    Positioned(
                      right: 8,
                      top: 8,
                      child: _GridTag(
                          text:
                              '${item.discountPercent.toStringAsFixed(0)}% OFF',
                          color: AppColors.navy),
                    ),
                  if (item.hasBogo)
                    Positioned(
                      left: 8,
                      bottom: 8,
                      child: _GridTag(
                          text: item.bogoLabel,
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
                  Text(item.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w600,
                          color: AppColors.navy)),
                  if (item.freeDelivery)
                    const Padding(
                      padding: EdgeInsets.only(top: 2),
                      child: Row(
                        children: [
                          Icon(Icons.delivery_dining_outlined,
                              size: 12, color: AppColors.success),
                          SizedBox(width: 4),
                          Text('Free delivery',
                              style: TextStyle(
                                  color: AppColors.success,
                                  fontSize: 11,
                                  fontWeight: FontWeight.w600)),
                        ],
                      ),
                    ),
                  const SizedBox(height: 4),
                  Row(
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
      padding:
          const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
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
