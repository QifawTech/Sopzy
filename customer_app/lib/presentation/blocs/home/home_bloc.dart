import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../../core/error/failures.dart';
import '../../../domain/entities/entities.dart';
import '../../../domain/usecases/usecases.dart';

String _errorMessage(Object e) => e is Failure ? e.message : e.toString();

abstract class HomeEvent extends Equatable {
  const HomeEvent();
  @override
  List<Object?> get props => [];
}

class HomeLoadRequested extends HomeEvent {}
class HomeSearchRequested extends HomeEvent {
  final String query;
  const HomeSearchRequested(this.query);
  @override
  List<Object?> get props => [query];
}
class HomeSearchCleared extends HomeEvent {}

abstract class HomeState extends Equatable {
  const HomeState();
  @override
  List<Object?> get props => [];
}

class HomeInitial extends HomeState {}
class HomeLoading extends HomeState {}
class HomeLoaded extends HomeState {
  final List<Store> stores;
  final SearchResults? searchResults;
  final String? searchQuery;
  const HomeLoaded({required this.stores, this.searchResults, this.searchQuery});
  @override
  List<Object?> get props => [stores, searchResults, searchQuery];
}
class HomeError extends HomeState {
  final String message;
  const HomeError(this.message);
  @override
  List<Object?> get props => [message];
}

class HomeBloc extends Bloc<HomeEvent, HomeState> {
  final GetAllStores getAllStores;
  final SearchAll searchAll;

  HomeBloc({required this.getAllStores, required this.searchAll}) : super(HomeInitial()) {
    on<HomeLoadRequested>(_onLoad);
    on<HomeSearchRequested>(_onSearch);
    on<HomeSearchCleared>(_onClear);
  }

  Future<void> _onLoad(HomeLoadRequested event, Emitter<HomeState> emit) async {
    final previous = state is HomeLoaded ? state as HomeLoaded : null;
    // First open shows loader. Refresh keeps the old stores on screen
    // and swaps quietly, like Swiggy. No blink.
    if (previous == null) emit(HomeLoading());
    try {
      final stores = await getAllStores();
      emit(HomeLoaded(stores: stores));
    } catch (e) {
      if (previous == null) emit(HomeError(_errorMessage(e)));
    }
  }

  Future<void> _onSearch(HomeSearchRequested event, Emitter<HomeState> emit) async {
    final query = event.query.trim();
    if (query.isEmpty) {
      add(HomeSearchCleared());
      return;
    }
    emit(HomeLoading());
    try {
      final stores = await getAllStores();
      final results = await searchAll(query);
      emit(HomeLoaded(stores: stores, searchResults: results, searchQuery: query));
    } catch (e) {
      emit(HomeError(_errorMessage(e)));
    }
  }

  Future<void> _onClear(HomeSearchCleared event, Emitter<HomeState> emit) async {
    add(HomeLoadRequested());
  }
}
