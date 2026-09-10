import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../domain/entities/entities.dart';
import '../blocs/auth/auth_bloc.dart';
import '../blocs/home/home_bloc.dart';
import 'store_screen.dart';
import 'search_screen.dart';
import 'login_screen.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return MultiBlocProvider(
      providers: [
        BlocProvider(create: (_) => sl<HomeBloc>()..add(HomeLoadRequested())),
        BlocProvider(create: (_) => sl<AuthBloc>()),
      ],
      child: const _HomeView(),
    );
  }
}

class _HomeView extends StatefulWidget {
  const _HomeView();

  @override
  State<_HomeView> createState() => _HomeViewState();
}

class _HomeViewState extends State<_HomeView> {
  final _searchCtrl = TextEditingController();
  Timer? _debounce;

  void _onSearchChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), () {
      if (value.trim().isEmpty) {
        context.read<HomeBloc>().add(HomeSearchCleared());
      } else {
        context.read<HomeBloc>().add(HomeSearchRequested(value));
      }
    });
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _searchCtrl.dispose();
    super.dispose();
  }

  void _onLogout() {
    context.read<AuthBloc>().add(AuthLogoutRequested());
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const LoginScreen()),
      (route) => false,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Sopzy'),
        actions: [
          IconButton(icon: const Icon(Icons.search), onPressed: () {
            Navigator.of(context).push(MaterialPageRoute(builder: (_) => const SearchScreen()));
          }),
          IconButton(icon: const Icon(Icons.logout), onPressed: _onLogout),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
            child: TextField(
              controller: _searchCtrl,
              onChanged: _onSearchChanged,
              decoration: InputDecoration(
                hintText: 'Search stores, items, categories...',
                prefixIcon: const Icon(Icons.search, color: AppColors.subtle),
                suffixIcon: _searchCtrl.text.isNotEmpty
                    ? IconButton(
                        icon: const Icon(Icons.close, color: AppColors.subtle),
                        onPressed: () {
                          _searchCtrl.clear();
                          context.read<HomeBloc>().add(HomeSearchCleared());
                        },
                      )
                    : null,
              ),
            ),
          ),
          Expanded(
            child: BlocBuilder<HomeBloc, HomeState>(
              builder: (context, state) {
                if (state is HomeLoading || state is HomeInitial) {
                  return const Center(child: CircularProgressIndicator(color: AppColors.coral));
                }
                if (state is HomeError) {
                  return Center(child: Text(state.message));
                }
                if (state is HomeLoaded) {
                  if (state.searchResults != null) {
                    return _SearchResultsView(results: state.searchResults!);
                  }
                  if (state.stores.isEmpty) {
                    return const Center(child: Text('No stores available yet', style: TextStyle(color: AppColors.subtle)));
                  }
                  return _StoresList(stores: state.stores);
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

class _StoresList extends StatelessWidget {
  final List<Store> stores;
  const _StoresList({required this.stores});

  @override
  Widget build(BuildContext context) {
    return ListView.builder(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      itemCount: stores.length,
      itemBuilder: (context, index) {
        final store = stores[index];
        return Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: InkWell(
            borderRadius: BorderRadius.circular(12),
            onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => StoreScreen(store: store))),
            child: Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.white,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppColors.cardBorder),
              ),
              child: Row(
                children: [
                  Container(
                    width: 64, height: 64,
                    decoration: BoxDecoration(
                      color: AppColors.mutedBg,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: store.logo != null
                        ? ClipRRect(
                            borderRadius: BorderRadius.circular(10),
                            child: Image.network(store.logo!, fit: BoxFit.cover, errorBuilder: (_, __, ___) =>
                                const Icon(Icons.store, color: AppColors.coral, size: 32)),
                          )
                        : const Icon(Icons.store, color: AppColors.coral, size: 32),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(store.name, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: AppColors.navy)),
                        if (store.address != null) ...[
                          const SizedBox(height: 4),
                          Text(store.address!, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: AppColors.subtle, fontSize: 12)),
                        ],
                        const SizedBox(height: 4),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                          decoration: BoxDecoration(
                            color: AppColors.coral.withValues(alpha: 0.1),
                            borderRadius: BorderRadius.circular(6),
                          ),
                          child: Text(store.type.toUpperCase(), style: const TextStyle(color: AppColors.coral, fontSize: 10, fontWeight: FontWeight.w600)),
                        ),
                      ],
                    ),
                  ),
                  const Icon(Icons.arrow_forward_ios, size: 14, color: AppColors.subtle),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}

class _SearchResultsView extends StatelessWidget {
  final SearchResults results;
  const _SearchResultsView({required this.results});

  @override
  Widget build(BuildContext context) {
    if (results.stores.isEmpty && results.items.isEmpty && results.categories.isEmpty) {
      return const Center(child: Text('No results found', style: TextStyle(color: AppColors.subtle)));
    }
    return ListView(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      children: [
        if (results.stores.isNotEmpty) ...[
          const _SectionTitle('Stores'),
          ...results.stores.map((s) => _StoreListTile(store: s)),
        ],
        if (results.items.isNotEmpty) ...[
          const _SectionTitle('Items'),
          ...results.items.map((i) => _ItemListTile(item: i)),
        ],
        if (results.categories.isNotEmpty) ...[
          const _SectionTitle('Categories'),
          ...results.categories.map((c) => _CategoryListTile(category: c)),
        ],
      ],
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

class _StoreListTile extends StatelessWidget {
  final Store store;
  const _StoreListTile({required this.store});

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        leading: const Icon(Icons.store, color: AppColors.coral),
        title: Text(store.name, style: const TextStyle(fontWeight: FontWeight.w600)),
        subtitle: store.address != null ? Text(store.address!) : null,
        trailing: const Icon(Icons.arrow_forward_ios, size: 14),
        onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => StoreScreen(store: store))),
      ),
    );
  }
}

class _ItemListTile extends StatelessWidget {
  final MenuItem item;
  const _ItemListTile({required this.item});

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        leading: const Icon(Icons.fastfood, color: AppColors.coral),
        title: Text(item.name, style: const TextStyle(fontWeight: FontWeight.w600)),
        subtitle: Text('Rs. ${item.price.toStringAsFixed(0)}'),
      ),
    );
  }
}

class _CategoryListTile extends StatelessWidget {
  final Category category;
  const _CategoryListTile({required this.category});

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        leading: const Icon(Icons.category, color: AppColors.coral),
        title: Text(category.name, style: const TextStyle(fontWeight: FontWeight.w600)),
        subtitle: category.description != null ? Text(category.description!) : null,
      ),
    );
  }
}
