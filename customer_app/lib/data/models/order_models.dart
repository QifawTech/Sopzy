class CustomerOrderItem {
  final String itemId;
  final String itemName;
  final double itemPrice;
  final int quantity;
  final double rowTotal;
  final String? variant;
  final List<String> addons;
  final bool rated;
  final int? ratingStars;
  final String? counterId;
  final String? counterName;

  CustomerOrderItem({
    required this.itemId,
    required this.itemName,
    required this.itemPrice,
    required this.quantity,
    required this.rowTotal,
    this.variant,
    this.addons = const [],
    this.rated = false,
    this.ratingStars,
    this.counterId,
    this.counterName,
  });

  factory CustomerOrderItem.fromJson(Map<String, dynamic> json) =>
      CustomerOrderItem(
        itemId: json['item_id']?.toString() ?? '',
        itemName: json['item_name']?.toString() ?? '',
        itemPrice: (json['item_price'] as num?)?.toDouble() ?? 0,
        quantity: (json['quantity'] as num?)?.toInt() ?? 0,
        rowTotal: (json['row_total'] as num?)?.toDouble() ?? 0,
        variant: json['variant'] as String?,
        addons: ((json['addons'] as List?) ?? [])
            .map((a) => (a is Map ? a['name'] : a)?.toString() ?? '')
            .where((n) => n.isNotEmpty)
            .toList(),
        rated: (json['rated'] as bool?) ?? false,
        ratingStars: (json['rating_stars'] as num?)?.toInt(),
        counterId: json['counter']?.toString(),
        counterName: json['counter_name']?.toString(),
      );
}

class CustomerOrderModel {
  final String id;
  final String orderId;
  final String store;
  final String? hall;
  final List<CustomerOrderItem> items;
  final double orderTotal;
  final String status;
  final String paymentStatus;
  final String? customerPhone;
  final String? address;
  final double? dropLat;
  final double? dropLng;
  final double? riderLat;
  final double? riderLng;
  final String? createdAt;
  final String? storeName;
  final String? storeLogo;
  final int? foodRating;
  final int? deliveryRating;
  final double subtotal;
  final double deliveryFee;
  final double deliveryGstPercent;
  final double deliveryGst;
  final double gstAmount;
  final double gstPercent;
  final bool gstInclusive;
  final bool gstExempt;
  final double cgstAmount;
  final double sgstAmount;
  final double taxableValue;
  final double exemptAmount;
  final double discountAmount;
  final double couponAmount;
  final String? couponCode;
  final String? deliveryCouponCode;
  final double walletAmount;
  final double pgFeePercent;
  final double pgFeeGstPercent;
  final double pgFee;
  final double pgFeeGst;
  final double payableTotal;
  final String paymentMethod;
  final String? storePhone;
  final String? storeAddress;
  final String? storeGstin;
  final String? riderName;
  final String? riderPhone;
  final String? riderImage;
  final double? riderRating;
  final int riderRatingCount;
  final List<Map<String, dynamic>> restaurants;
  final Map<String, dynamic>? storeCard;
  final String? groupId;

  CustomerOrderModel({
    required this.id,
    required this.orderId,
    required this.store,
    required this.items,
    required this.orderTotal,
    required this.status,
    required this.paymentStatus,
    this.hall,
    this.customerPhone,
    this.address,
    this.dropLat,
    this.dropLng,
    this.riderLat,
    this.riderLng,
    this.createdAt,
    this.storeName,
    this.storeLogo,
    this.foodRating,
    this.deliveryRating,
    this.subtotal = 0,
    this.deliveryFee = 0,
    this.deliveryGstPercent = 0,
    this.deliveryGst = 0,
    this.gstAmount = 0,
    this.gstPercent = 0,
    this.gstInclusive = false,
    this.gstExempt = false,
    this.cgstAmount = 0,
    this.sgstAmount = 0,
    this.taxableValue = 0,
    this.exemptAmount = 0,
    this.discountAmount = 0,
    this.couponAmount = 0,
    this.walletAmount = 0,
    this.pgFeePercent = 0,
    this.pgFeeGstPercent = 0,
    this.pgFee = 0,
    this.pgFeeGst = 0,
    this.payableTotal = 0,
    this.couponCode,
    this.deliveryCouponCode,
    this.paymentMethod = '',
    this.storePhone,
    this.storeAddress,
    this.storeGstin,
    this.riderName,
    this.riderPhone,
    this.riderImage,
    this.riderRating,
    this.riderRatingCount = 0,
    this.restaurants = const [],
    this.storeCard,
    this.groupId,
  });

  factory CustomerOrderModel.fromJson(Map<String, dynamic> json) {
    final loc =
        json['restaurant_service']?['location'] as Map<String, dynamic>?;
    final sc = json['store_card'] as Map<String, dynamic>?;
    final rd = json['rider'] as Map<String, dynamic>?;
    return CustomerOrderModel(
      id: json['_id']?.toString() ?? json['id']?.toString() ?? '',
      orderId: json['order_id']?.toString() ?? '',
      store: json['store']?.toString() ?? '',
      hall: json['hall']?.toString(),
      items: ((json['items'] as List?) ?? [])
          .map((e) => CustomerOrderItem.fromJson(e as Map<String, dynamic>))
          .toList(),
      orderTotal: (json['order_total'] as num?)?.toDouble() ?? 0,
      status: json['status']?.toString() ?? '',
      paymentStatus: json['payment_status']?.toString() ?? '',
      customerPhone: json['customer_phone'] as String?,
      address: loc?['address'] as String?,
      dropLat: (loc?['lat'] as num?)?.toDouble(),
      dropLng: (loc?['lng'] as num?)?.toDouble(),
      riderLat: (json['rider_lat'] as num?)?.toDouble(),
      riderLng: (json['rider_lng'] as num?)?.toDouble(),
      createdAt: json['created_at'] as String?,
      storeName: (sc?['name'] ?? json['store_name']) as String?,
      storeLogo: (sc?['logo'] ?? json['store_logo']) as String?,
      foodRating: (json['food_rating'] as num?)?.toInt(),
      deliveryRating: (json['delivery_rating'] as num?)?.toInt(),
      subtotal: (json['subtotal'] as num?)?.toDouble() ?? 0,
      deliveryFee: (json['delivery_fee'] as num?)?.toDouble() ?? 0,
      deliveryGstPercent:
          (json['delivery_gst_percent'] as num?)?.toDouble() ?? 0,
      deliveryGst: (json['delivery_gst'] as num?)?.toDouble() ?? 0,
      gstAmount: (json['gst_amount'] as num?)?.toDouble() ?? 0,
      gstPercent: (json['gst_percent'] as num?)?.toDouble() ?? 0,
      gstInclusive: json['gst_inclusive'] as bool? ?? false,
      gstExempt: json['gst_exempt'] as bool? ?? false,
      cgstAmount: (json['cgst_amount'] as num?)?.toDouble() ?? 0,
      sgstAmount: (json['sgst_amount'] as num?)?.toDouble() ?? 0,
      taxableValue: (json['taxable_value'] as num?)?.toDouble() ?? 0,
      exemptAmount: (json['exempt_amount'] as num?)?.toDouble() ?? 0,
      discountAmount: (json['discount_amount'] as num?)?.toDouble() ?? 0,
      couponAmount: (json['coupon_amount'] as num?)?.toDouble() ?? 0,
      couponCode: json['coupon_code'] as String?,
      deliveryCouponCode: json['delivery_coupon_code'] as String?,
      walletAmount: (json['wallet_amount'] as num?)?.toDouble() ?? 0,
      pgFeePercent: (json['pg_fee_percent'] as num?)?.toDouble() ?? 0,
      pgFeeGstPercent: (json['pg_fee_gst_percent'] as num?)?.toDouble() ?? 0,
      pgFee: (json['pg_fee'] as num?)?.toDouble() ?? 0,
      pgFeeGst: (json['pg_fee_gst'] as num?)?.toDouble() ?? 0,
      payableTotal: (json['payable_total'] as num?)?.toDouble() ?? 0,
      paymentMethod: json['payment_method']?.toString() ?? '',
      storePhone: (sc?['phone'] ?? json['store_phone']) as String?,
      storeAddress: sc?['address'] as String?,
      storeGstin: sc?['gstin'] as String?,
      riderName: rd?['name'] as String?,
      riderPhone: rd?['phone'] as String?,
      riderImage: rd?['image'] as String?,
      riderRating: (rd?['rating'] as num?)?.toDouble(),
      riderRatingCount: (rd?['rating_count'] as num?)?.toInt() ?? 0,
      restaurants:
          (json['restaurants'] as List?)?.cast<Map<String, dynamic>>() ?? [],
      storeCard: json['store_card'] as Map<String, dynamic>?,
      groupId: json['group_id']?.toString(),
    );
  }
}
