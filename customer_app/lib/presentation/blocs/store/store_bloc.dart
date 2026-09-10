import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../../domain/entities/entities.dart';
import '../../../domain/usecases/usecases.dart';

abstract class StoreEvent extends Equatable {
  const StoreEvent();
  @override
  List<Object?> get props => [];
}

class StoreLoadRequested extends StoreEvent {
  final String storeId;
  const StoreLoadRequested(this.storeId);
  @override
  List<Object?> get props => [storeId];
}

class StoreCategorySelected extends StoreEvent {
  final String? categoryId;
  const StoreCategorySelected(this.categoryId);
  @override
  List<Object?> get props => [categoryId];
}

class StoreSearchRequested extends StoreEvent {
  final String query;
  const StoreSearchRequested(this.query);
  @override
  List<Object?> get props => [query];
}

abstract class StoreState extends Equatable {
  const StoreState();
  @override
  List<Object?> get props => [];
}

class StoreInitial extends StoreState {}
class StoreLoading extends StoreState {}
class StoreLoaded extends StoreState {
  final List<Category> categories;
  final List<MenuItem> items;
  final String? selectedCategoryId;
  final String? searchQuery;
  final String storeId;
  const StoreLoaded({
    required this.categories,
    required this.items,
    required this.storeId,
    this.selectedCategoryId,
    this.searchQuery,
  });
  @override
  List<Object?> get props => [categories, items, selectedCategoryId, searchQuery, storeId];
}
class StoreError extends StoreState {
  final String message;
  const StoreError(this.message);
  @override
  List<Object?> get props => [message];
}

class StoreBloc extends Bloc<StoreEvent, StoreState> {
  final GetCategories getCategories;
  final GetMenuItems getMenuItems;
  final SearchItems searchItems;

  String? _currentStoreId;
  List<Category> _allCategories = [];
  List<MenuItem> _allItems = [];

  StoreBloc({required this.getCategories, required this.getMenuItems, required this.searchItems}) : super(StoreInitial()) {
    on<StoreLoadRequested>(_onLoad);
    on<StoreCategorySelected>(_onCategory);
    on<StoreSearchRequested>(_onSearch);
  }

  Future<void> _onLoad(StoreLoadRequested event, Emitter<StoreState> emit) async {
    _currentStoreId = event.storeId;
    emit(StoreLoading());
    try {
      final categories = await getCategories(event.storeId);
      final items = await getMenuItems(event.storeId);
      _allCategories = categories;
      _allItems = items;
      emit(StoreLoaded(categories: categories, items: items, storeId: event.storeId));
    } catch (e) {
      emit(StoreError(e.toString()));
    }
  }

  void _onCategory(StoreCategorySelected event, Emitter<StoreState> emit) {
    if (state is! StoreLoaded) return;
    final current = state as StoreLoaded;
    final filtered = event.categoryId == null
        ? _allItems
        : _allItems.where((item) => item.category == event.categoryId).toList();
    emit(StoreLoaded(
      categories: _allCategories,
      items: filtered,
      storeId: current.storeId,
      selectedCategoryId: event.categoryId,
      searchQuery: current.searchQuery,
    ));
  }

  Future<void> _onSearch(StoreSearchRequested event, Emitter<StoreState> emit) async {
    if (state is! StoreLoaded || _currentStoreId == null) return;
    final current = state as StoreLoaded;
    final query = event.query.trim();
    if (query.isEmpty) {
      emit(StoreLoaded(
        categories: _allCategories,
        items: _allItems,
        storeId: current.storeId,
        selectedCategoryId: current.selectedCategoryId,
        searchQuery: null,
      ));
      return;
    }
    try {
      final results = await searchItems(query, storeId: _currentStoreId);
      emit(StoreLoaded(
        categories: _allCategories,
        items: results,
        storeId: current.storeId,
        selectedCategoryId: null,
        searchQuery: query,
      ));
    } catch (e) {
      emit(StoreError(e.toString()));
    }
  }
}
