class StoreModel {
  final String id;
  final String name;
  final String storeId;
  final String? logo;
  final String type;
  final String? address;
  final String? phone;

  StoreModel({
    required this.id,
    required this.name,
    required this.storeId,
    this.logo,
    required this.type,
    this.address,
    this.phone,
  });

  factory StoreModel.fromJson(Map<String, dynamic> json) => StoreModel(
    id: json['_id']?.toString() ?? '',
    name: json['name']?.toString() ?? '',
    storeId: json['store_id']?.toString() ?? '',
    logo: json['logo'] as String?,
    type: json['type']?.toString() ?? 'restaurant',
    address: json['address'] as String?,
    phone: json['phone'] as String?,
  );
}

class CategoryModel {
  final String id;
  final String name;
  final String? description;
  final String? image;

  CategoryModel({required this.id, required this.name, this.description, this.image});

  factory CategoryModel.fromJson(Map<String, dynamic> json) => CategoryModel(
    id: json['_id']?.toString() ?? '',
    name: json['name']?.toString() ?? '',
    description: json['description'] as String?,
    image: json['image'] as String?,
  );
}

class MenuItemModel {
  final String id;
  final String name;
  final String? description;
  final double price;
  final String? image;
  final String? category;
  final String? store;
  final bool isAvailable;

  MenuItemModel({
    required this.id,
    required this.name,
    this.description,
    required this.price,
    this.image,
    this.category,
    this.store,
    this.isAvailable = true,
  });

  factory MenuItemModel.fromJson(Map<String, dynamic> json) => MenuItemModel(
    id: json['_id']?.toString() ?? '',
    name: json['name']?.toString() ?? '',
    description: json['description'] as String?,
    price: (json['price'] as num?)?.toDouble() ?? 0.0,
    image: json['image'] as String?,
    category: json['category']?.toString(),
    store: json['store']?.toString(),
    isAvailable: json['is_available'] as bool? ?? true,
  );
}

class SearchResultsModel {
  final List<StoreModel> stores;
  final List<MenuItemModel> items;
  final List<CategoryModel> categories;

  SearchResultsModel({required this.stores, required this.items, required this.categories});

  factory SearchResultsModel.fromJson(Map<String, dynamic> json) => SearchResultsModel(
    stores: (json['stores'] as List? ?? []).map((e) => StoreModel.fromJson(e as Map<String, dynamic>)).toList(),
    items: (json['items'] as List? ?? []).map((e) => MenuItemModel.fromJson(e as Map<String, dynamic>)).toList(),
    categories: (json['categories'] as List? ?? []).map((e) => CategoryModel.fromJson(e as Map<String, dynamic>)).toList(),
  );
}
