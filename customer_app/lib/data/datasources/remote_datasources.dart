import '../models/models.dart';
import 'api_client.dart';

class StoreRemoteDataSource {
  final ApiClient client;
  StoreRemoteDataSource(this.client);

  Future<List<StoreModel>> getAllStores() async {
    final data = await client.get('/search/stores', query: {'limit': '50'});
    return (data as List).map((e) => StoreModel.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<List<StoreModel>> searchStores(String query) async {
    final data = await client.get('/search/stores', query: {'q': query, 'limit': '20'});
    return (data as List).map((e) => StoreModel.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<List<CategoryModel>> getCategories(String storeId) async {
    final data = await client.get('/menu/store/$storeId/categories/public');
    return (data as List).map((e) => CategoryModel.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<List<MenuItemModel>> getMenuItems(String storeId) async {
    final data = await client.get('/menu/store/$storeId');
    return (data as List).map((e) => MenuItemModel.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<List<MenuItemModel>> searchItems(String query, {String? storeId}) async {
    final params = <String, String>{'q': query, 'limit': '20'};
    if (storeId != null) params['store_id'] = storeId;
    final data = await client.get('/search/items', query: params);
    return (data as List).map((e) => MenuItemModel.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<List<CategoryModel>> searchCategories(String query, {String? storeId}) async {
    final params = <String, String>{'q': query, 'limit': '20'};
    if (storeId != null) params['store_id'] = storeId;
    final data = await client.get('/search/categories', query: params);
    return (data as List).map((e) => CategoryModel.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<SearchResultsModel> searchAll(String query) async {
    final data = await client.get('/search/all', query: {'q': query, 'limit': '10'});
    return SearchResultsModel.fromJson(data as Map<String, dynamic>);
  }
}

class AuthRemoteDataSource {
  final ApiClient client;
  AuthRemoteDataSource(this.client);

  Future<void> register({
    required String name,
    required String email,
    required String phone,
    required String username,
    required String password,
    String? profileImage,
  }) async {
    await client.post('/customer/register', body: {
      'name': name,
      'email': email,
      'phone': phone,
      'username': username,
      'password': password,
      if (profileImage != null && profileImage.isNotEmpty) 'profile_image': profileImage,
    });
  }

  Future<void> login({required String username, required String password}) async {
    final data = await client.post('/customer/login', body: {
      'username': username,
      'password': password,
    });
    await client.setToken(data['access_token'] as String);
  }

  Future<void> logout() => client.setToken(null);

  Future<bool> isLoggedIn() async {
    await client.init();
    return client.isAuthenticated;
  }
}
