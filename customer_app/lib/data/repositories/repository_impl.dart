import '../../domain/entities/entities.dart';
import '../../domain/repositories/repositories.dart';
import '../datasources/remote_datasources.dart';
import '../datasources/api_client.dart';
import '../models/models.dart';

class StoreRepositoryImpl implements StoreRepository {
  final StoreRemoteDataSource remote;

  StoreRepositoryImpl(this.remote);

  Store _mapStore(StoreModel m) => Store(
    id: m.id, name: m.name, storeId: m.storeId,
    logo: m.logo, type: m.type, address: m.address, phone: m.phone,
  );

  Category _mapCategory(CategoryModel m) => Category(
    id: m.id, name: m.name, description: m.description, image: m.image,
  );

  MenuItem _mapMenuItem(MenuItemModel m) => MenuItem(
    id: m.id, name: m.name, description: m.description,
    price: m.price, image: m.image, category: m.category,
    store: m.store, isAvailable: m.isAvailable,
  );

  @override
  Future<List<Store>> getAllStores() async {
    final stores = await remote.getAllStores();
    return stores.map<Store>(_mapStore).toList();
  }

  @override
  Future<List<Store>> searchStores(String query) async {
    final stores = await remote.searchStores(query);
    return stores.map<Store>(_mapStore).toList();
  }

  @override
  Future<List<Category>> getCategories(String storeId) async {
    final categories = await remote.getCategories(storeId);
    return categories.map<Category>(_mapCategory).toList();
  }

  @override
  Future<List<MenuItem>> getMenuItems(String storeId) async {
    final items = await remote.getMenuItems(storeId);
    return items.map<MenuItem>(_mapMenuItem).toList();
  }

  @override
  Future<List<MenuItem>> searchItems(String query, {String? storeId}) async {
    final items = await remote.searchItems(query, storeId: storeId);
    return items.map<MenuItem>(_mapMenuItem).toList();
  }

  @override
  Future<List<Category>> searchCategories(String query, {String? storeId}) async {
    final categories = await remote.searchCategories(query, storeId: storeId);
    return categories.map<Category>(_mapCategory).toList();
  }

  @override
  Future<SearchResults> searchAll(String query) async {
    final results = await remote.searchAll(query);
    return SearchResults(
      stores: results.stores.map<Store>(_mapStore).toList(),
      items: results.items.map<MenuItem>(_mapMenuItem).toList(),
      categories: results.categories.map<Category>(_mapCategory).toList(),
    );
  }
}

class AuthRepositoryImpl implements AuthRepository {
  final AuthRemoteDataSource remote;
  final ApiClient apiClient;

  AuthRepositoryImpl(this.remote, this.apiClient);

  @override
  Future<void> register({required String name, required String email, required String phone, required String username, required String password, String? profileImage}) =>
    remote.register(name: name, email: email, phone: phone, username: username, password: password, profileImage: profileImage);

  @override
  Future<void> login({required String username, required String password}) =>
    remote.login(username: username, password: password);

  @override
  Future<void> logout() => remote.logout();

  @override
  Future<bool> isLoggedIn() => remote.isLoggedIn();
}
