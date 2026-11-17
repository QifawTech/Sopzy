import '../../core/config/veg_preference.dart';
import '../models/models.dart';
import 'api_client.dart';

class StoreRemoteDataSource {
  final ApiClient client;
  StoreRemoteDataSource(this.client);

  Future<List<StoreModel>> getAllStores() async {
    final veg = VegPreference.wire;
    final data = await client.get(
      '/search/stores',
      query: {'limit': '50', if (veg != null) 'veg': veg},
    );
    return (data as List)
        .map((e) => StoreModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<List<StoreModel>> searchStores(String query) async {
    final veg = VegPreference.wire;
    final data = await client.get(
      '/search/stores',
      query: {'q': query, 'limit': '20', if (veg != null) 'veg': veg},
    );
    return (data as List)
        .map((e) => StoreModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<List<CategoryModel>> getCategories(String storeId) async {
    final data = await client.get('/menu/store/$storeId/categories/public');
    return (data as List)
        .map((e) => CategoryModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<List<MenuItemModel>> getMenuItems(String storeId) async {
    final data = await client.get('/menu/store/$storeId');
    return (data as List)
        .map((e) => MenuItemModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<List<MenuItemModel>> searchItems(
    String query, {
    String? storeId,
  }) async {
    final params = <String, String>{'q': query, 'limit': '20'};
    if (storeId != null) params['store_id'] = storeId;
    final data = await client.get('/search/items', query: params);
    return (data as List)
        .map((e) => MenuItemModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<List<CategoryModel>> searchCategories(
    String query, {
    String? storeId,
  }) async {
    final params = <String, String>{'q': query, 'limit': '20'};
    if (storeId != null) params['store_id'] = storeId;
    final data = await client.get('/search/categories', query: params);
    return (data as List)
        .map((e) => CategoryModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<SearchResultsModel> searchAll(String query) async {
    final data = await client.get(
      '/search/all',
      query: {'q': query, 'limit': '10'},
    );
    return SearchResultsModel.fromJson(data as Map<String, dynamic>);
  }

  Future<List<BannerModel>> getGlobalBanners() async {
    final data = await client.get('/banners/global');
    return (data as List)
        .map((e) => BannerModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<List<PopupAdModel>> getCustomerPopupAds() async {
    final data = await client.get('/ads/customer-popup');
    return (data as List)
        .map((e) => PopupAdModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<List<BannerModel>> getStoreBanners(String storeId) async {
    final data = await client.get('/banners/store/$storeId');
    return (data as List)
        .map((e) => BannerModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<List<String>> getStoreTopDishes(String storeId, {String? veg}) async {
    final data = await client.get(
      '/home/store-top-dishes',
      query: {'store_id': storeId, if (veg != null) 'veg': veg},
    );
    return (data as List)
        .map((e) => e.toString())
        .where((u) => u.isNotEmpty)
        .toList();
  }

  Future<List<MenuItemModel>> getHomeCombos({
    String filter = 'all',
    String? veg,
  }) async {
    final data = await client.get(
      '/home/combos',
      query: {'filter': filter, if (veg != null) 'veg': veg},
    );
    return (data as List)
        .map((e) => MenuItemModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<List<String>> getHomeCategories() async {
    final data = await client.get('/home/categories');
    return (data as List)
        .map((e) => (e as Map<String, dynamic>)['name']?.toString() ?? '')
        .where((n) => n.isNotEmpty)
        .toList();
  }

  Future<List<GlobalCategoryModel>> getGlobalCategories() async {
    final data = await client.get('/global-categories/public');
    return (data as List)
        .map((e) => GlobalCategoryModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<List<MenuItemModel>> getCategoryItems(
    String term, {
    String filter = 'all',
    String? veg,
  }) async {
    final data = await client.get(
      '/home/category-items',
      query: {'q': term, 'filter': filter, if (veg != null) 'veg': veg},
    );
    return (data as List)
        .map((e) => MenuItemModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<Map<String, dynamic>> getHallMenu(String hallId) async {
    final data = await client.get(
      '/home/hall-menu',
      query: {'hall_id': hallId},
    );
    return data as Map<String, dynamic>;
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
    await client.post(
      '/customer/register',
      body: {
        'name': name,
        'email': email,
        'phone': phone,
        'username': username,
        'password': password,
        if (profileImage != null && profileImage.isNotEmpty)
          'profile_image': profileImage,
      },
    );
  }

  Future<void> login({
    required String username,
    required String password,
  }) async {
    final data = await client.post(
      '/customer/login',
      body: {'username': username, 'password': password},
    );
    await client.setTokens(
      accessToken: data['access_token'] as String?,
      refreshToken: data['refresh_token'] as String?,
    );
  }

  Future<void> logout() =>
      client.setTokens(accessToken: null, refreshToken: null);

  Future<bool> isLoggedIn() async {
    await client.init();
    return client.isAuthenticated;
  }

  Future<CustomerProfileModel> getProfile() async {
    await client.init();
    final data = await client.get('/customer/me');
    return CustomerProfileModel.fromJson(data as Map<String, dynamic>);
  }

  Future<CustomerProfileModel> updateProfile({
    String? name,
    String? phone,
    String? profileImage,
  }) async {
    await client.init();
    final data = await client.patch(
      '/customer/me',
      body: {
        if (name != null) 'name': name,
        if (phone != null) 'phone': phone,
        if (profileImage != null) 'profile_image': profileImage,
      },
    );
    return CustomerProfileModel.fromJson(data as Map<String, dynamic>);
  }

  Future<List<CustomerAddressModel>> getAddresses() async {
    await client.init();
    final data = await client.get('/customer/addresses');
    return ((data as List?) ?? [])
        .map((e) => CustomerAddressModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<CustomerAddressModel> addAddress({
    required String label,
    String? receiverName,
    String? flat,
    required String address,
    String? landmark,
    String? phone,
    required double lat,
    required double lng,
  }) async {
    await client.init();
    final data = await client.post(
      '/customer/addresses',
      body: {
        'label': label,
        if (receiverName != null && receiverName.isNotEmpty)
          'receiver_name': receiverName,
        if (flat != null && flat.isNotEmpty) 'flat': flat,
        'address': address,
        if (landmark != null && landmark.isNotEmpty) 'landmark': landmark,
        if (phone != null && phone.isNotEmpty) 'phone': phone,
        'lat': lat,
        'lng': lng,
      },
    );
    return CustomerAddressModel.fromJson(data as Map<String, dynamic>);
  }

  Future<void> deleteAddress(String id) async {
    await client.init();
    await client.delete('/customer/addresses/$id');
  }
}
