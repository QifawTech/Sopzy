class StoreModel {
  final String id;
  final String name;
  final String storeId;
  final String? logo;
  final String type;
  final String? address;
  final String? phone;
  final bool deliveryFeeEnabled;
  final double deliveryFee;
  final double? lat;
  final double? lng;
  final double custBase;
  final double custPerKm;
  final double custFreeKm;
  final bool gstEnabled;
  final double gstPercent;
  final bool gstInclusive;
  final bool gstExempt;
  final double? rating;
  final int? ratingCount;
  final List<String> cuisines;
  final int? forTwo;
  final int? maxOff;
  final bool pureVeg;
  final String? prepEta;

  StoreModel({
    required this.id,
    required this.name,
    required this.storeId,
    this.logo,
    required this.type,
    this.address,
    this.phone,
    this.deliveryFeeEnabled = false,
    this.deliveryFee = 0,
    this.lat,
    this.lng,
    this.custBase = 25,
    this.custPerKm = 7,
    this.custFreeKm = 2,
    this.gstEnabled = false,
    this.gstPercent = 0,
    this.gstInclusive = false,
    this.gstExempt = false,
    this.rating,
    this.ratingCount,
    this.cuisines = const [],
    this.forTwo,
    this.maxOff,
    this.pureVeg = false,
    this.prepEta,
  });

  factory StoreModel.fromJson(Map<String, dynamic> json) => StoreModel(
    id: json['_id']?.toString() ?? '',
    name: json['name']?.toString() ?? '',
    storeId: json['store_id']?.toString() ?? '',
    logo: json['logo'] as String?,
    type: json['type']?.toString() ?? 'restaurant',
    address: json['address'] as String?,
    phone: json['phone'] as String?,
    deliveryFeeEnabled: json['delivery_fee_enabled'] as bool? ?? false,
    deliveryFee: (json['delivery_fee'] as num?)?.toDouble() ?? 0,
    lat: (json['lat'] as num?)?.toDouble(),
    lng: (json['lng'] as num?)?.toDouble(),
    custBase: (json['cust_base'] as num?)?.toDouble() ?? 25,
    custPerKm: (json['cust_per_km'] as num?)?.toDouble() ?? 7,
    custFreeKm: (json['cust_free_km'] as num?)?.toDouble() ?? 2,
    gstEnabled: json['gst_enabled'] as bool? ?? false,
    gstPercent: (json['gst_percent'] as num?)?.toDouble() ?? 0,
    gstInclusive: json['gst_inclusive'] as bool? ?? false,
    gstExempt: json['gst_exempt'] as bool? ?? false,
    rating: (json['rating'] as num?)?.toDouble(),
    ratingCount: (json['rating_count'] as num?)?.toInt(),
    cuisines: ((json['cuisines'] as List?) ?? [])
        .map((e) => e.toString())
        .toList(),
    forTwo: (json['for_two'] as num?)?.toInt(),
    maxOff: (json['max_off'] as num?)?.toInt(),
    pureVeg: (json['pure_veg'] as bool?) ?? false,
    prepEta: json['prep_eta'] as String?,
  );
}

class CategoryModel {
  final String id;
  final String name;
  final String? description;
  final String? image;

  CategoryModel({
    required this.id,
    required this.name,
    this.description,
    this.image,
  });

  factory CategoryModel.fromJson(Map<String, dynamic> json) => CategoryModel(
    id: json['_id']?.toString() ?? '',
    name: (json['name'] ?? json['category_name'])?.toString() ?? '',
    description: json['description'] as String?,
    image: json['image'] as String?,
  );
}

class GlobalCategoryModel {
  final String id;
  final String name;
  final String? image;

  GlobalCategoryModel({required this.id, required this.name, this.image});

  factory GlobalCategoryModel.fromJson(Map<String, dynamic> json) =>
      GlobalCategoryModel(
        id: json['id']?.toString() ?? '',
        name: json['name']?.toString() ?? '',
        image: json['image'] as String?,
      );
}

class ItemOptionModel {
  final String name;
  final double price;

  ItemOptionModel({required this.name, required this.price});

  factory ItemOptionModel.fromJson(Map<String, dynamic> json) =>
      ItemOptionModel(
        name: json['name']?.toString() ?? '',
        price: (json['price'] as num?)?.toDouble() ?? 0.0,
      );
}

class MenuItemModel {
  final String id;
  final String name;
  final String? description;
  final double price;
  final String? image;
  final String? category;
  final String? categoryName;
  final String? store;
  final String? storeName;
  final String? storeLogo;
  final bool isAvailable;
  final bool isCombo;
  final bool freeDelivery;
  final double discountPercent;
  final String offerType;
  final int bogoBuyX;
  final int bogoGetY;
  final List<ItemOptionModel> variants;
  final List<ItemOptionModel> addOns;
  final String? counterId;
  final String? counterName;
  final String? counterLogo;
  final String? hall;
  final bool isVeg;
  final double? rating;
  final int? ratingCount;

  MenuItemModel({
    required this.id,
    required this.name,
    this.description,
    required this.price,
    this.image,
    this.category,
    this.categoryName,
    this.store,
    this.storeName,
    this.storeLogo,
    this.isAvailable = true,
    this.isCombo = false,
    this.freeDelivery = false,
    this.discountPercent = 0.0,
    this.offerType = 'none',
    this.bogoBuyX = 0,
    this.bogoGetY = 0,
    this.variants = const [],
    this.addOns = const [],
    this.counterId,
    this.counterName,
    this.counterLogo,
    this.hall,
    this.isVeg = true,
    this.rating,
    this.ratingCount,
  });

  factory MenuItemModel.fromJson(Map<String, dynamic> json) {
    final rc = (json['rating_count'] as num?)?.toInt() ?? 0;
    final rt = (json['rating_total'] as num?)?.toDouble() ?? 0;
    var rating = (json['rating'] as num?)?.toDouble();
    if (rating == null && rc > 0) {
      rating = double.parse((rt / rc).toStringAsFixed(1));
    }
    return MenuItemModel(
      id: json['_id']?.toString() ?? '',
      name: json['name']?.toString() ?? '',
      description: json['description'] as String?,
      price: (json['price'] as num?)?.toDouble() ?? 0.0,
      image: json['image'] as String?,
      category: json['category']?.toString(),
      categoryName: json['category_name'] as String?,
      store: json['store']?.toString(),
      storeName: json['store_name']?.toString(),
      storeLogo: json['store_logo'] as String?,
      isAvailable: json['is_available'] as bool? ?? true,
      isCombo: json['is_combo'] as bool? ?? false,
      freeDelivery: json['free_delivery'] as bool? ?? false,
      discountPercent: (json['discount_percent'] as num?)?.toDouble() ?? 0.0,
      offerType: json['offer_type']?.toString() ?? 'none',
      bogoBuyX: (json['bogo_buy_x'] as num?)?.toInt() ?? 0,
      bogoGetY: (json['bogo_get_y'] as num?)?.toInt() ?? 0,
      variants: (json['variants'] as List? ?? [])
          .map((e) => ItemOptionModel.fromJson(e as Map<String, dynamic>))
          .toList(),
      addOns: (json['add_ons'] as List? ?? [])
          .map((e) => ItemOptionModel.fromJson(e as Map<String, dynamic>))
          .toList(),
      counterId: json['counter_id']?.toString(),
      counterName: json['counter_name']?.toString(),
      counterLogo: json['counter_logo'] as String?,
      hall: json['hall']?.toString(),
      isVeg: (json['is_veg'] as bool?) ?? true,
      rating: rating,
      ratingCount: rc > 0 ? rc : null,
    );
  }
}

class SearchResultsModel {
  final List<StoreModel> stores;
  final List<MenuItemModel> items;
  final List<CategoryModel> categories;

  SearchResultsModel({
    required this.stores,
    required this.items,
    required this.categories,
  });

  factory SearchResultsModel.fromJson(Map<String, dynamic> json) =>
      SearchResultsModel(
        stores: (json['stores'] as List? ?? [])
            .map((e) => StoreModel.fromJson(e as Map<String, dynamic>))
            .toList(),
        items: (json['items'] as List? ?? [])
            .map((e) => MenuItemModel.fromJson(e as Map<String, dynamic>))
            .toList(),
        categories: (json['categories'] as List? ?? [])
            .map((e) => CategoryModel.fromJson(e as Map<String, dynamic>))
            .toList(),
      );
}

class CustomerProfileModel {
  final String id;
  final String email;
  final String username;
  final String? name;
  final String? phone;
  final String? profileImage;

  CustomerProfileModel({
    required this.id,
    required this.email,
    required this.username,
    this.name,
    this.phone,
    this.profileImage,
  });

  factory CustomerProfileModel.fromJson(Map<String, dynamic> json) =>
      CustomerProfileModel(
        id: json['id']?.toString() ?? '',
        email: json['email']?.toString() ?? '',
        username: json['username']?.toString() ?? '',
        name: json['name']?.toString(),
        phone: json['phone']?.toString(),
        profileImage: json['profile_image'] as String?,
      );
}

class CustomerAddressModel {
  final String id;
  final String label;
  final String? receiverName;
  final String? flat;
  final String address;
  final String? landmark;
  final String? phone;
  final double lat;
  final double lng;

  CustomerAddressModel({
    required this.id,
    required this.label,
    this.receiverName,
    this.flat,
    required this.address,
    this.landmark,
    this.phone,
    required this.lat,
    required this.lng,
  });

  factory CustomerAddressModel.fromJson(Map<String, dynamic> json) =>
      CustomerAddressModel(
        id: json['id']?.toString() ?? '',
        label: json['label']?.toString() ?? 'home',
        receiverName: json['receiver_name']?.toString(),
        flat: json['flat']?.toString(),
        address: json['address']?.toString() ?? '',
        landmark: json['landmark']?.toString(),
        phone: json['phone']?.toString(),
        lat: (json['lat'] as num?)?.toDouble() ?? 0.0,
        lng: (json['lng'] as num?)?.toDouble() ?? 0.0,
      );
}

class BannerModel {
  final String id;
  final String scope;
  final String title;
  final String? subtitle;
  final String? image;
  final String? store;
  final String? storeName;
  final String? storeLogo;
  final String? menuItem;

  BannerModel({
    required this.id,
    required this.scope,
    required this.title,
    this.subtitle,
    this.image,
    this.store,
    this.storeName,
    this.storeLogo,
    this.menuItem,
  });

  factory BannerModel.fromJson(Map<String, dynamic> json) => BannerModel(
    id: (json['_id'] ?? json['id'])?.toString() ?? '',
    scope: json['scope']?.toString() ?? 'store',
    title: json['title']?.toString() ?? '',
    subtitle: json['subtitle'] as String?,
    image: json['image'] as String?,
    store: json['store']?.toString(),
    storeName: json['store_name'] as String?,
    storeLogo: json['store_logo'] as String?,
    menuItem: json['menu_item']?.toString(),
  );
}

class PopupAdModel {
  final String id;
  final String mediaType;
  final String mediaUrl;
  final String title;

  PopupAdModel({
    required this.id,
    required this.mediaType,
    required this.mediaUrl,
    required this.title,
  });

  factory PopupAdModel.fromJson(Map<String, dynamic> json) => PopupAdModel(
    id: (json['_id'] ?? json['id'])?.toString() ?? '',
    mediaType: json['media_type']?.toString() ?? 'image',
    mediaUrl: json['media_url']?.toString() ?? '',
    title: json['title']?.toString() ?? '',
  );
}

class WishlistModel {
  final List<MenuItemModel> items;
  final List<StoreModel> stores;

  WishlistModel({required this.items, required this.stores});

  factory WishlistModel.fromJson(Map<String, dynamic> json) => WishlistModel(
    items: (json['items'] as List? ?? [])
        .map((e) => MenuItemModel.fromJson(e as Map<String, dynamic>))
        .toList(),
    stores: (json['stores'] as List? ?? [])
        .map((e) => StoreModel.fromJson(e as Map<String, dynamic>))
        .toList(),
  );
}

class TopItemModel {
  final MenuItemModel item;
  final int orderedQty;

  TopItemModel({required this.item, required this.orderedQty});

  factory TopItemModel.fromJson(Map<String, dynamic> json) => TopItemModel(
    item: MenuItemModel.fromJson(json),
    orderedQty: (json['ordered_qty'] as num?)?.toInt() ?? 0,
  );
}
