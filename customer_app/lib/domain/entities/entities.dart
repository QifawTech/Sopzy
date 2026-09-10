class Store {
  final String id;
  final String name;
  final String storeId;
  final String? logo;
  final String type;
  final String? address;
  final String? phone;

  Store({
    required this.id,
    required this.name,
    required this.storeId,
    this.logo,
    required this.type,
    this.address,
    this.phone,
  });
}

class Category {
  final String id;
  final String name;
  final String? description;
  final String? image;

  Category({required this.id, required this.name, this.description, this.image});
}

class MenuItem {
  final String id;
  final String name;
  final String? description;
  final double price;
  final String? image;
  final String? category;
  final String? store;
  final bool isAvailable;

  MenuItem({
    required this.id,
    required this.name,
    this.description,
    required this.price,
    this.image,
    this.category,
    this.store,
    this.isAvailable = true,
  });
}

class SearchResults {
  final List<Store> stores;
  final List<MenuItem> items;
  final List<Category> categories;

  SearchResults({required this.stores, required this.items, required this.categories});
}
