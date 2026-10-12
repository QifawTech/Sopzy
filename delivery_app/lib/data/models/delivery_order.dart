class DeliveryOrderItem {
  final String itemId;
  final String itemName;
  final double itemPrice;
  final int quantity;
  final String? variant;

  DeliveryOrderItem({
    required this.itemId, required this.itemName,
    required this.itemPrice, required this.quantity, this.variant,
  });

  factory DeliveryOrderItem.fromJson(Map<String, dynamic> json) => DeliveryOrderItem(
    itemId: json['item_id']?.toString() ?? '',
    itemName: json['item_name']?.toString() ?? '',
    itemPrice: (json['item_price'] as num?)?.toDouble() ?? 0,
    quantity: (json['quantity'] as num?)?.toInt() ?? 0,
    variant: json['variant'] as String?,
  );
}

class DeliveryOrderModel {
  final String id;
  final String orderId;
  final String store;
  final List<DeliveryOrderItem> items;
  final double orderTotal;
  final String status;
  final String paymentStatus;
  final String? customerPhone;
  final String? address;
  final double? dropLat;
  final double? dropLng;
  final String? createdAt;
  final bool deliveryAccepted;
  final String? deliveryRequestedAt;
  final int? prepMinutes;
  final double deliveryFee;
  final double? riderPayout;

  DeliveryOrderModel({
    required this.id, required this.orderId, required this.store,
    required this.items, required this.orderTotal, required this.status,
    required this.paymentStatus, this.customerPhone, this.address,
    this.dropLat, this.dropLng, this.createdAt,
    this.deliveryAccepted = true, this.deliveryRequestedAt, this.prepMinutes,
    this.deliveryFee = 0, this.riderPayout,
  });

  int get itemCount => items.fold(0, (s, i) => s + i.quantity);

  /// Real earning. New orders carry rider_payout. Old ones fall back to fee.
  double get payout => riderPayout ?? deliveryFee;

  /// True when this order waits for my Accept/Reject tap.
  bool get needsDecision => !deliveryAccepted;

  factory DeliveryOrderModel.fromJson(Map<String, dynamic> json) {
    final loc = json['restaurant_service']?['location'] as Map<String, dynamic>?;
    return DeliveryOrderModel(
      id: json['_id']?.toString() ?? json['id']?.toString() ?? '',
      orderId: json['order_id']?.toString() ?? '',
      store: json['store']?.toString() ?? '',
      items: ((json['items'] as List?) ?? [])
          .map((e) => DeliveryOrderItem.fromJson(e as Map<String, dynamic>))
          .toList(),
      orderTotal: (json['order_total'] as num?)?.toDouble() ?? 0,
      status: json['status']?.toString() ?? '',
      paymentStatus: json['payment_status']?.toString() ?? '',
      customerPhone: json['customer_phone'] as String?,
      address: loc?['address'] as String?,
      dropLat: (loc?['lat'] as num?)?.toDouble(),
      dropLng: (loc?['lng'] as num?)?.toDouble(),
      createdAt: json['created_at'] as String?,
      deliveryAccepted: json['delivery_accepted'] as bool? ?? true,
      deliveryRequestedAt: json['delivery_requested_at']?.toString(),
      prepMinutes: (json['prep_minutes'] as num?)?.toInt(),
      deliveryFee: (json['delivery_fee'] as num?)?.toDouble() ?? 0,
      riderPayout: (json['rider_payout'] as num?)?.toDouble(),
    );
  }
}
