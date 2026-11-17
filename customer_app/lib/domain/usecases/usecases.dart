import '../repositories/repositories.dart';
import '../entities/entities.dart';

class GetAllStores {
  final StoreRepository repo;
  GetAllStores(this.repo);
  Future<List<Store>> call() => repo.getAllStores();
}

class GetCategories {
  final StoreRepository repo;
  GetCategories(this.repo);
  Future<List<Category>> call(String storeId) => repo.getCategories(storeId);
}

class GetMenuItems {
  final StoreRepository repo;
  GetMenuItems(this.repo);
  Future<List<MenuItem>> call(String storeId) => repo.getMenuItems(storeId);
}

class SearchAll {
  final StoreRepository repo;
  SearchAll(this.repo);
  Future<SearchResults> call(String query) => repo.searchAll(query);
}

class SearchStores {
  final StoreRepository repo;
  SearchStores(this.repo);
  Future<List<Store>> call(String query) => repo.searchStores(query);
}

class SearchItems {
  final StoreRepository repo;
  SearchItems(this.repo);
  Future<List<MenuItem>> call(String query, {String? storeId}) => repo.searchItems(query, storeId: storeId);
}

class SearchCategories {
  final StoreRepository repo;
  SearchCategories(this.repo);
  Future<List<Category>> call(String query, {String? storeId}) => repo.searchCategories(query, storeId: storeId);
}

class Login {
  final AuthRepository repo;
  Login(this.repo);
  Future<void> call({required String username, required String password}) =>
    repo.login(username: username, password: password);
}

class Register {
  final AuthRepository repo;
  Register(this.repo);
  Future<void> call({required String name, required String email, required String phone, required String username, required String password, String? profileImage}) =>
    repo.register(name: name, email: email, phone: phone, username: username, password: password, profileImage: profileImage);
}

class Logout {
  final AuthRepository repo;
  Logout(this.repo);
  Future<void> call() => repo.logout();
}

class IsLoggedIn {
  final AuthRepository repo;
  IsLoggedIn(this.repo);
  Future<bool> call() => repo.isLoggedIn();
}

class GetProfile {
  final AuthRepository repo;
  GetProfile(this.repo);
  Future<CustomerProfile> call() => repo.getProfile();
}

class UpdateProfile {
  final AuthRepository repo;
  UpdateProfile(this.repo);
  Future<CustomerProfile> call({String? name, String? phone, String? profileImage}) =>
      repo.updateProfile(name: name, phone: phone, profileImage: profileImage);
}

class GetAddresses {
  final AuthRepository repo;
  GetAddresses(this.repo);
  Future<List<CustomerAddress>> call() => repo.getAddresses();
}

class SaveAddress {
  final AuthRepository repo;
  SaveAddress(this.repo);
  Future<CustomerAddress> call({required String label, String? receiverName, String? flat, required String address, String? landmark, String? phone, required double lat, required double lng}) =>
      repo.addAddress(label: label, receiverName: receiverName, flat: flat, address: address, landmark: landmark, phone: phone, lat: lat, lng: lng);
}

class DeleteAddress {
  final AuthRepository repo;
  DeleteAddress(this.repo);
  Future<void> call(String id) => repo.deleteAddress(id);
}
