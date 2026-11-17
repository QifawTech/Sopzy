import 'dart:async';

import 'package:flutter/material.dart';
import '../../core/config/veg_preference.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/app_image.dart';
import '../../domain/entities/entities.dart';
import '../../domain/usecases/usecases.dart';
import 'item_detail_screen.dart';
import 'store_screen.dart';
import '../widgets/add_to_cart_button.dart';
import '../widgets/rating_badge.dart';
import '../widgets/veg_mark.dart';
import '../widgets/wishlist_heart.dart';

class SearchScreen extends StatefulWidget {
  const SearchScreen({super.key});

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  final _searchCtrl = TextEditingController();
  Timer? _debounce;
  bool _isLoading = false;
  String? _error;
  SearchResults? _results;
  String _lastQuery = '';

  void _onChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), () {
      final q = value.trim();
      if (q.isEmpty) {
        setState(() {
          _results = null;
          _error = null;
          _lastQuery = '';
        });
        return;
      }
      _performSearch(q);
    });
  }

  Future<void> _performSearch(String query) async {
    final q = query.trim();
    if (q.isEmpty) return;
    setState(() {
      _isLoading = true;
      _error = null;
      _lastQuery = q;
    });
    try {
      final results = await sl<SearchAll>().call(q);
      if (!mounted) return;
      setState(() {
        _results = results;
        _isLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString().replaceFirst('Exception: ', '');
        _isLoading = false;
      });
    }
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
      appBar: AppBar(title: const Text('Search')),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(16),
            child: TextField(
              controller: _searchCtrl,
              autofocus: true,
              textInputAction: TextInputAction.search,
              onChanged: _onChanged,
              onSubmitted: _performSearch,
              decoration: InputDecoration(
                hintText: 'Search stores, items, categories...',
                prefixIcon: const Icon(Icons.search, color: AppColors.subtle),
                suffixIcon: IconButton(
                  icon: const Icon(Icons.send, color: AppColors.coral),
                  onPressed: () => _performSearch(_searchCtrl.text),
                ),
              ),
            ),
          ),
          Expanded(child: _buildBody()),
        ],
      ),
    );
  }

  Widget _buildBody() {
    if (_isLoading) {
      return const Center(child: CircularProgressIndicator(color: AppColors.coral));
    }
    if (_error != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(_error!, textAlign: TextAlign.center),
              const SizedBox(height: 12),
              ElevatedButton(
                onPressed: () => _performSearch(_lastQuery),
                child: const Text('Retry'),
              ),
            ],
          ),
        ),
      );
    }
    final results = _results;
    if (results == null) {
      return const Center(
        child: Text('Type and press enter to search', style: TextStyle(color: AppColors.subtle)),
      );
    }
    final items = results.items
        .where((i) => VegPreference.matches(i.isVeg))
        .toList();
    if (results.stores.isEmpty && items.isEmpty) {
      return Center(
        child: Text('No results for "$_lastQuery"', style: const TextStyle(color: AppColors.subtle)),
      );
    }
    return ListView(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      children: [
        if (results.stores.isNotEmpty) ...[
          const _SectionTitle('Restaurants'),
          ...results.stores.map((s) => Card(
                margin: const EdgeInsets.only(bottom: 8),
                child: ListTile(
                  leading: ClipRRect(
                    borderRadius: BorderRadius.circular(8),
                    child: SizedBox(
                      width: 56,
                      height: 56,
                      child: s.logo != null && s.logo!.isNotEmpty
                          ? AppImage(image: s.logo!, fit: BoxFit.cover, fallbackIcon: Icons.store)
                          : Container(
                              color: AppColors.mutedBg,
                              child: const Icon(Icons.store, color: AppColors.coral),
                            ),
                    ),
                  ),
                  title: Text(s.name, style: const TextStyle(fontWeight: FontWeight.w600)),
                  subtitle: s.address != null ? Text(s.address!, maxLines: 1, overflow: TextOverflow.ellipsis) : null,
                  trailing: const Icon(Icons.arrow_forward_ios, size: 14),
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => StoreScreen(store: s)),
                  ),
                ),
              )),
        ],
        if (items.isNotEmpty) ...[
          const _SectionTitle('Dishes'),
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 2,
              childAspectRatio: 0.72,
              crossAxisSpacing: 12,
              mainAxisSpacing: 12,
            ),
            itemCount: items.length,
            itemBuilder: (_, index) {
              final i = items[index];
              return _DishGridCard(item: i);
            },
          ),
        ],
      ],
    );
  }
}

class _DishGridCard extends StatelessWidget {
  final MenuItem item;
  const _DishGridCard({required this.item});

  @override
  Widget build(BuildContext context) {
    final sid = item.store ?? item.counterId ?? '';
    return GestureDetector(
      onTap: () {
        final store = item.store ?? '';
        if (store.isEmpty) return;
        Navigator.of(context).push(
          MaterialPageRoute(
              builder: (_) =>
                  ItemDetailScreen(item: item, storeId: store)),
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
                    child: AppImage(
                      image: item.image,
                      width: double.infinity,
                      fit: BoxFit.cover,
                      fallbackIcon: Icons.fastfood,
                    ),
                  ),
                  if (item.isCombo)
                    const Positioned(
                      left: 8,
                      top: 8,
                      child: _MiniTag(
                          text: 'COMBO', color: AppColors.coral),
                    ),
                  if (item.discountPercent > 0)
                    Positioned(
                      right: 8,
                      top: 8,
                      child: _MiniTag(
                          text:
                              '${item.discountPercent.toStringAsFixed(0)}% OFF',
                          color: AppColors.navy),
                    ),
                  Positioned(
                    right: 4,
                    bottom: 4,
                    child: WishlistHeart(itemId: item.id),
                  ),
                  if (item.rating != null)
                    Positioned(
                      left: 8,
                      bottom: 8,
                      child: RatingBadge(rating: item.rating!),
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
                  const SizedBox(height: 2),
                  if ((item.storeName ?? '').isNotEmpty)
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
                                  fontSize: 11,
                                  color: AppColors.subtle)),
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
                              if (item.discountPercent > 0)
                                Text('Rs. ${item.price.toStringAsFixed(0)}',
                                    style: const TextStyle(
                                        fontSize: 12,
                                        color: AppColors.subtle,
                                        decoration:
                                            TextDecoration.lineThrough)),
                              if (item.discountPercent > 0)
                                const SizedBox(width: 6),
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
                      if (sid.isNotEmpty) ...[
                        const SizedBox(width: 6),
                        AddToCartButton(item: item, storeId: sid),
                      ],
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

class _MiniTag extends StatelessWidget {
  final String text;
  final Color color;
  const _MiniTag({required this.text, required this.color});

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

class _SectionTitle extends StatelessWidget {
  final String title;
  const _SectionTitle(this.title);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(4, 16, 0, 8),
      child: Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.navy)),
    );
  }
}
