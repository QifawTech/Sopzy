import 'package:flutter/material.dart';

import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../data/datasources/wishlist_datasource.dart';
import '../../data/models/model_mappers.dart';
import '../../domain/entities/entities.dart';
import '../widgets/saved_dish_card.dart';

class TopOrdersScreen extends StatefulWidget {
  const TopOrdersScreen({super.key});

  @override
  State<TopOrdersScreen> createState() => _TopOrdersScreenState();
}

class _TopOrdersScreenState extends State<TopOrdersScreen> {
  List<(MenuItem, int)> _items = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final rows = await sl<WishlistRemoteDataSource>().getTopItems();
      if (!mounted) return;
      setState(() {
        _items =
            rows.map((r) => (mapMenuItemModel(r.item), r.orderedQty)).toList();
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('My Top Orders')),
      body: _loading
          ? const Center(
              child: CircularProgressIndicator(color: AppColors.coral))
          : _items.isEmpty
              ? const _Empty(
                  icon: Icons.local_fire_department_outlined,
                  title: 'No orders yet',
                  subtitle: 'Your most ordered dishes will show up here.',
                )
              : RefreshIndicator(
                  color: AppColors.coral,
                  onRefresh: _load,
                  child: GridView.builder(
                    padding: const EdgeInsets.all(12),
                    gridDelegate:
                        const SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 2,
                      mainAxisSpacing: 12,
                      crossAxisSpacing: 12,
                      childAspectRatio: 0.72,
                    ),
                    itemCount: _items.length,
                    itemBuilder: (context, i) => SavedDishCard(
                      item: _items[i].$1,
                      badge: 'Ordered ${_items[i].$2}x',
                    ),
                  ),
                ),
    );
  }
}

class _Empty extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  const _Empty(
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
