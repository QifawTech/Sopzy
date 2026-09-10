import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';

class SearchScreen extends StatefulWidget {
  const SearchScreen({super.key});

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  final _searchCtrl = TextEditingController();
  bool _isLoading = false;
  String _lastQuery = '';

  Future<void> _performSearch(String query) async {
    setState(() {
      _isLoading = true;
      _lastQuery = query;
    });
    await Future.delayed(const Duration(milliseconds: 200));
    if (mounted) setState(() => _isLoading = false);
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
              onSubmitted: _performSearch,
              decoration: const InputDecoration(
                hintText: 'Search stores, items, categories...',
                prefixIcon: Icon(Icons.search, color: AppColors.subtle),
              ),
            ),
          ),
          Expanded(
            child: _isLoading
                ? const Center(child: CircularProgressIndicator(color: AppColors.coral))
                : Center(child: Text(_lastQuery.isEmpty ? 'Type and press enter to search' : 'No results', style: const TextStyle(color: AppColors.subtle))),
          ),
        ],
      ),
    );
  }
}
