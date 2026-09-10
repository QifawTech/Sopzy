import '../entities/entities.dart';

abstract class StoreRepository {
  Future<List<Store>> getAllStores();
  Future<List<Store>> searchStores(String query);
  Future<List<Category>> getCategories(String storeId);
  Future<List<MenuItem>> getMenuItems(String storeId);
  Future<List<MenuItem>> searchItems(String query, {String? storeId});
  Future<List<Category>> searchCategories(String query, {String? storeId});
  Future<SearchResults> searchAll(String query);
}

abstract class AuthRepository {
  Future<void> register({required String name, required String email, required String phone, required String username, required String password, String? profileImage});
  Future<void> login({required String username, required String password});
  Future<void> logout();
  Future<bool> isLoggedIn();
}
