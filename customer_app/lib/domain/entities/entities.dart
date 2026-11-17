import 'dart:math' as math;

double _kmBetween(double lat1, double lng1, double lat2, double lng2) {
  const r = 6371.0;
  final dLat = (lat2 - lat1) * math.pi / 180;
  final dLng = (lng2 - lng1) * math.pi / 180;
  final a = math.sin(dLat / 2) * math.sin(dLat / 2) +
      math.cos(lat1 * math.pi / 180) *
          math.cos(lat2 * math.pi / 180) *
          math.sin(dLng / 2) *
          math.sin(dLng / 2);
  return 2 * r * math.asin(math.sqrt(a));
}

class Store {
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

  Store({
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

  String get deliveryLine => deliveryFeeEnabled && deliveryFee > 0
      ? 'Delivery Rs.${deliveryFee.toStringAsFixed(0)}'
      : 'Free delivery';

  String get deliveryFromLine => 'Delivery from Rs.${custBase.toStringAsFixed(0)}';

  /// Swiggy style fee. Shop pin to address pin. No pin = base only.
  double feeFor(double? dropLat, double? dropLng) {
    if (lat == null || lng == null || dropLat == null || dropLng == null) {
      return custBase;
    }
    final km = _kmBetween(lat!, lng!, dropLat, dropLng);
    final paid = km - custFreeKm;
    return custBase + custPerKm * (paid > 0 ? paid : 0);
  }
}

class Category {
  final String id;
  final String name;
  final String? description;
  final String? image;

  Category({required this.id, required this.name, this.description, this.image});
}

class ItemOption {
  final String name;
  final double price;

  ItemOption({required this.name, required this.price});
}

class MenuItem {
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
  final List<ItemOption> variants;
  final List<ItemOption> addOns;
  final String? counterId;
  final String? counterName;
  final String? counterLogo;
  final String? hall;
  final bool isVeg;
  final double? rating;
  final int? ratingCount;

  MenuItem({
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
    this.discountPercent = 0,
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

  bool get hasOffer => discountPercent > 0;

  bool get hasBogo => offerType == 'bogo' && bogoBuyX > 0 && bogoGetY > 0;

  String get bogoLabel => 'B$bogoBuyX-G$bogoGetY';

  double priceAfterDiscount(double base) {
    if (discountPercent <= 0) return base;
    final pct = discountPercent > 90 ? 90.0 : discountPercent;
    return base * (1 - pct / 100);
  }

  double get effectivePrice => priceAfterDiscount(price);
}

class SearchResults {
  final List<Store> stores;
  final List<MenuItem> items;
  final List<Category> categories;

  SearchResults({required this.stores, required this.items, required this.categories});
}

class CustomerProfile {
  final String id;
  final String email;
  final String username;
  final String? name;
  final String? phone;
  final String? profileImage;

  CustomerProfile({
    required this.id,
    required this.email,
    required this.username,
    this.name,
    this.phone,
    this.profileImage,
  });
}

class CustomerAddress {
  final String id;
  final String label;
  final String? receiverName;
  final String? flat;
  final String address;
  final String? landmark;
  final String? phone;
  final double lat;
  final double lng;

  CustomerAddress({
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

  String get title => [
        if (flat != null && flat!.isNotEmpty) flat!,
        address,
      ].join(', ');
}
