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
    deliveryFeeEnabled: m.deliveryFeeEnabled, deliveryFee: m.deliveryFee,
    lat: m.lat, lng: m.lng,
    custBase: m.custBase, custPerKm: m.custPerKm, custFreeKm: m.custFreeKm,
    gstEnabled: m.gstEnabled, gstPercent: m.gstPercent, gstInclusive: m.gstInclusive,
    rating: m.rating, prepEta: m.prepEta, ratingCount: m.ratingCount,
    cuisines: m.cuisines, forTwo: m.forTwo, maxOff: m.maxOff, pureVeg: m.pureVeg,
  );

  Category _mapCategory(CategoryModel m) => Category(
    id: m.id, name: m.name, description: m.description, image: m.image,
  );

  MenuItem _mapMenuItem(MenuItemModel m) => MenuItem(
    id: m.id, name: m.name, description: m.description,
    price: m.price, image: m.image, category: m.category,
    categoryName: m.categoryName,
    store: m.store, storeName: m.storeName, storeLogo: m.storeLogo,
    counterId: m.counterId, counterName: m.counterName, counterLogo: m.counterLogo, hall: m.hall, isVeg: m.isVeg, rating: m.rating, ratingCount: m.ratingCount,
    isAvailable: m.isAvailable, isCombo: m.isCombo,
    freeDelivery: m.freeDelivery, discountPercent: m.discountPercent,
    offerType: m.offerType, bogoBuyX: m.bogoBuyX, bogoGetY: m.bogoGetY,
    variants: m.variants.map((v) => ItemOption(name: v.name, price: v.price)).toList(),
    addOns: m.addOns.map((a) => ItemOption(name: a.name, price: a.price)).toList(),
  );

  // Visibility lives on the server (store toggle). Client lists everything sent.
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

  CustomerProfile _mapProfile(CustomerProfileModel m) => CustomerProfile(
    id: m.id, email: m.email, username: m.username,
    name: m.name, phone: m.phone, profileImage: m.profileImage,
  );

  @override
  Future<CustomerProfile> getProfile() async => _mapProfile(await remote.getProfile());

  @override
  Future<CustomerProfile> updateProfile({String? name, String? phone, String? profileImage}) async =>
      _mapProfile(await remote.updateProfile(name: name, phone: phone, profileImage: profileImage));

  CustomerAddress _mapAddress(CustomerAddressModel m) => CustomerAddress(
    id: m.id, label: m.label, receiverName: m.receiverName,
    flat: m.flat, address: m.address,
    landmark: m.landmark, phone: m.phone, lat: m.lat, lng: m.lng,
  );

  @override
  Future<List<CustomerAddress>> getAddresses() async =>
      (await remote.getAddresses()).map(_mapAddress).toList();

  @override
  Future<CustomerAddress> addAddress({required String label, String? receiverName, String? flat, required String address, String? landmark, String? phone, required double lat, required double lng}) async =>
      _mapAddress(await remote.addAddress(label: label, receiverName: receiverName, flat: flat, address: address, landmark: landmark, phone: phone, lat: lat, lng: lng));

  @override
  Future<void> deleteAddress(String id) => remote.deleteAddress(id);
}
