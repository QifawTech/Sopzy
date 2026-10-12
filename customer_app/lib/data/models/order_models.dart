class CustomerOrderItem {
  final String itemId;
  final String itemName;
  final double itemPrice;
  final int quantity;
  final double rowTotal;

  CustomerOrderItem({
    required this.itemId, required this.itemName,
    required this.itemPrice, required this.quantity, required this.rowTotal,
  });

  factory CustomerOrderItem.fromJson(Map<String, dynamic> json) => CustomerOrderItem(
    itemId: json['item_id']?.toString() ?? '',
    itemName: json['item_name']?.toString() ?? '',
    itemPrice: (json['item_price'] as num?)?.toDouble() ?? 0,
    quantity: (json['quantity'] as num?)?.toInt() ?? 0,
    rowTotal: (json['row_total'] as num?)?.toDouble() ?? 0,
  );
}

class CustomerOrderModel {
  final String id;
  final String orderId;
  final String store;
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

  CustomerOrderModel({
    required this.id, required this.orderId, required this.store,
    required this.items, required this.orderTotal, required this.status,
    required this.paymentStatus, this.customerPhone, this.address,
    this.dropLat, this.dropLng, this.riderLat, this.riderLng, this.createdAt,
  });

  factory CustomerOrderModel.fromJson(Map<String, dynamic> json) {
    final loc = json['restaurant_service']?['location'] as Map<String, dynamic>?;
    return CustomerOrderModel(
      id: json['_id']?.toString() ?? json['id']?.toString() ?? '',
      orderId: json['order_id']?.toString() ?? '',
      store: json['store']?.toString() ?? '',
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
    );
  }
}
