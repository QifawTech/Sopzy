import 'package:flutter/material.dart';

import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../data/datasources/wishlist_datasource.dart';
import '../../data/models/model_mappers.dart';
import '../../domain/entities/entities.dart';
import '../blocs/wishlist/wishlist_store.dart';
import '../widgets/saved_dish_card.dart';
import 'home_screen.dart';

class WishlistScreen extends StatefulWidget {
  const WishlistScreen({super.key});

  @override
  State<WishlistScreen> createState() => _WishlistScreenState();
}

class _WishlistScreenState extends State<WishlistScreen> {
  List<MenuItem> _items = [];
  List<Store> _stores = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
    wishlistRefreshTick.addListener(_load);
  }

  @override
  void dispose() {
    wishlistRefreshTick.removeListener(_load);
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final data = await sl<WishlistRemoteDataSource>().getWishlist();
      if (!mounted) return;
      setState(() {
        _items = data.items.map(mapMenuItemModel).toList();
        _stores = data.stores.map(mapStoreModel).toList();
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Wishlist'),
          bottom: const TabBar(
            labelColor: AppColors.coral,
            unselectedLabelColor: AppColors.subtle,
            indicatorColor: AppColors.coral,
            tabs: [
              Tab(text: 'Items'),
              Tab(text: 'Restaurants'),
            ],
          ),
        ),
        body: _loading
            ? const Center(
                child: CircularProgressIndicator(color: AppColors.coral))
            : TabBarView(
                children: [
                  _itemsGrid(),
                  _storesList(),
                ],
              ),
      ),
    );
  }

  Widget _itemsGrid() {
    return ListenableBuilder(
      listenable: sl<WishlistStore>(),
      builder: (context, _) {
        final items = _items
            .where((i) => sl<WishlistStore>().isItemSaved(i.id))
            .toList();
        if (items.isEmpty) {
          return const _EmptyState(
            icon: Icons.favorite_border,
            title: 'No saved dishes yet',
            subtitle: 'Tap the heart on any dish to save it here.',
          );
        }
        return RefreshIndicator(
          color: AppColors.coral,
          onRefresh: _load,
          child: GridView.builder(
            padding: const EdgeInsets.fromLTRB(12, 12, 12, 160),
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 2,
              mainAxisSpacing: 12,
              crossAxisSpacing: 12,
              childAspectRatio: 0.72,
            ),
            itemCount: items.length,
            itemBuilder: (context, i) => SavedDishCard(item: items[i]),
          ),
        );
      },
    );
  }

  Widget _storesList() {
    return ListenableBuilder(
      listenable: sl<WishlistStore>(),
      builder: (context, _) {
        final stores = _stores
            .where((s) => sl<WishlistStore>().isStoreSaved(s.id))
            .toList();
        if (stores.isEmpty) {
          return const _EmptyState(
            icon: Icons.storefront_outlined,
            title: 'No saved restaurants yet',
            subtitle: 'Tap the heart on any restaurant to save it here.',
          );
        }
        return RefreshIndicator(
          color: AppColors.coral,
          onRefresh: _load,
          child: ListView(
            padding: const EdgeInsets.only(top: 8, bottom: 160),
            children: [
              for (final store in stores)
                homeStoreBigCard(context, store, const []),
            ],
          ),
        );
      },
    );
  }
}

class _EmptyState extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  const _EmptyState(
      {required this.icon, required this.title, required this.subtitle});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 56, color: AppColors.subtle),
            const SizedBox(height: 14),
            Text(title,
                style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                    color: AppColors.navy)),
            const SizedBox(height: 6),
            Text(subtitle,
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 13, color: AppColors.subtle)),
          ],
        ),
      ),
    );
  }
}
