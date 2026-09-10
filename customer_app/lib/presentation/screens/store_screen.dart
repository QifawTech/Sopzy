import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../domain/entities/entities.dart';
import '../blocs/store/store_bloc.dart';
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

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.store.name)),
      body: Column(
        children: [
          if (widget.store.address != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
              child: Row(
                children: [
                  const Icon(Icons.location_on, size: 14, color: AppColors.subtle),
                  const SizedBox(width: 4),
                  Expanded(child: Text(widget.store.address!, style: const TextStyle(color: AppColors.subtle, fontSize: 12))),
                ],
              ),
            ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
            child: TextField(
              controller: _searchCtrl,
              onChanged: (v) => context.read<StoreBloc>().add(StoreSearchRequested(v)),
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
                  return const Center(child: CircularProgressIndicator(color: AppColors.coral));
                }
                if (state is StoreError) {
                  return Center(child: Text(state.message));
                }
                if (state is StoreLoaded) {
                  return Column(
                    children: [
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
                            : ListView.builder(
                                padding: const EdgeInsets.all(12),
                                itemCount: state.items.length,
                                itemBuilder: (context, i) => _ItemCard(item: state.items[i]),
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

class _ItemCard extends StatelessWidget {
  final MenuItem item;
  const _ItemCard({required this.item});

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => ItemDetailScreen(item: item))),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            children: [
              Container(
                width: 72, height: 72,
                decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(10)),
                child: item.image != null
                    ? ClipRRect(borderRadius: BorderRadius.circular(10), child: Image.network(item.image!, fit: BoxFit.cover, errorBuilder: (_, __, ___) => const Icon(Icons.fastfood, color: AppColors.coral)))
                    : const Icon(Icons.fastfood, color: AppColors.coral, size: 32),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(item.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppColors.navy)),
                    if (item.description != null && item.description!.isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text(item.description!, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: AppColors.subtle, fontSize: 12)),
                    ],
                    const SizedBox(height: 6),
                    Text('Rs. ${item.price.toStringAsFixed(0)}', style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: AppColors.coral)),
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
