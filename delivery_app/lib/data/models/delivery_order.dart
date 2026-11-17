class RiderPay {
  final double deliveryFee;
  final double commissionPercent;
  final double commission;
  final double tdsPercent;
  final double tds;
  final double net;

  const RiderPay({
    this.deliveryFee = 0,
    this.commissionPercent = 0,
    this.commission = 0,
    this.tdsPercent = 0,
    this.tds = 0,
    this.net = 0,
  });

  factory RiderPay.fromJson(Map<String, dynamic> json) => RiderPay(
    deliveryFee: (json['delivery_fee'] as num?)?.toDouble() ?? 0,
    commissionPercent: (json['commission_percent'] as num?)?.toDouble() ?? 0,
    commission: (json['commission'] as num?)?.toDouble() ?? 0,
    tdsPercent: (json['tds_percent'] as num?)?.toDouble() ?? 0,
    tds: (json['tds'] as num?)?.toDouble() ?? 0,
    net: (json['net'] as num?)?.toDouble() ?? 0,
  );
}

class DeliveryOrderItem {
  final String itemId;
  final String itemName;
  final double itemPrice;
  final int quantity;
  final String? variant;

  DeliveryOrderItem({
    required this.itemId,
    required this.itemName,
    required this.itemPrice,
    required this.quantity,
    this.variant,
  });

  factory DeliveryOrderItem.fromJson(Map<String, dynamic> json) =>
      DeliveryOrderItem(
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
  final String storeName;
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
  final RiderPay? riderPay;
  final double? riderToStoreKm;
  final double? riderToStoreMin;
  final double? storeToCustomerKm;
  final double? storeToCustomerMin;

  DeliveryOrderModel({
    required this.id,
    required this.orderId,
    required this.store,
    this.storeName = 'Store',
    required this.items,
    required this.orderTotal,
    required this.status,
    required this.paymentStatus,
    this.customerPhone,
    this.address,
    this.dropLat,
    this.dropLng,
    this.createdAt,
    this.deliveryAccepted = true,
    this.deliveryRequestedAt,
    this.prepMinutes,
    this.deliveryFee = 0,
    this.riderPayout,
    this.riderPay,
    this.riderToStoreKm,
    this.riderToStoreMin,
    this.storeToCustomerKm,
    this.storeToCustomerMin,
  });

  int get itemCount => items.fold(0, (s, i) => s + i.quantity);

  /// Real earning. Server breakdown first, then stored payout, then fee.
  double get payout => riderPay?.net ?? riderPayout ?? deliveryFee;

  /// True when this order waits for my Accept/Reject tap.
  bool get needsDecision => !deliveryAccepted;

  factory DeliveryOrderModel.fromJson(Map<String, dynamic> json) {
    final loc =
        json['restaurant_service']?['location'] as Map<String, dynamic>?;
    return DeliveryOrderModel(
      id: json['_id']?.toString() ?? json['id']?.toString() ?? '',
      orderId: json['order_id']?.toString() ?? '',
      store: json['store']?.toString() ?? '',
      storeName: json['store_name']?.toString() ?? 'Store',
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
      riderPay: json['rider_pay'] is Map<String, dynamic>
          ? RiderPay.fromJson(json['rider_pay'] as Map<String, dynamic>)
          : null,
      riderToStoreKm: (json['rider_to_store_km'] as num?)?.toDouble(),
      riderToStoreMin: (json['rider_to_store_min'] as num?)?.toDouble(),
      storeToCustomerKm: (json['store_to_customer_km'] as num?)?.toDouble(),
      storeToCustomerMin: (json['store_to_customer_min'] as num?)?.toDouble(),
    );
  }
}

class DeliveryStopModel {
  final String store;
  final String storeName;
  final List<String> orderIds;
  final double lat;
  final double lng;
  final int sequence;
  final String status;
  final double? legDistanceKm;
  final double? legDurationMin;
  final String? pickupReadyAt;
  final String? pickedUpAt;

  DeliveryStopModel({
    required this.store,
    required this.storeName,
    this.orderIds = const [],
    required this.lat,
    required this.lng,
    this.sequence = 0,
    this.status = 'pending',
    this.legDistanceKm,
    this.legDurationMin,
    this.pickupReadyAt,
    this.pickedUpAt,
  });

  bool get pickedUp => status == 'picked_up';
  bool get ready => status == 'ready';

  factory DeliveryStopModel.fromJson(Map<String, dynamic> json) =>
      DeliveryStopModel(
        store: json['store']?.toString() ?? '',
        storeName: json['store_name']?.toString() ?? 'Store',
        orderIds: ((json['order_ids'] as List?) ?? [])
            .map((e) => e.toString())
            .toList(),
        lat: (json['lat'] as num?)?.toDouble() ?? 0,
        lng: (json['lng'] as num?)?.toDouble() ?? 0,
        sequence: (json['sequence'] as num?)?.toInt() ?? 0,
        status: json['status']?.toString() ?? 'pending',
        legDistanceKm: (json['leg_distance_km'] as num?)?.toDouble(),
        legDurationMin: (json['leg_duration_min'] as num?)?.toDouble(),
        pickupReadyAt: json['pickup_ready_at']?.toString(),
        pickedUpAt: json['picked_up_at']?.toString(),
      );
}

class DeliveryTripModel {
  final String tripId;
  final String groupId;
  final List<String> orderIds;
  final List<DeliveryStopModel> stops;
  final double? dropLat;
  final double? dropLng;
  final String? address;
  final String? customerPhone;
  final String status;
  final bool deliveryAccepted;
  final String? deliveryRequestedAt;
  final double deliveryFee;
  final double? riderPayout;
  final RiderPay? riderPay;
  final double? routeDistanceKm;
  final double? routeDurationMin;
  final double? dropLegDistanceKm;
  final double? dropLegDurationMin;
  final String? createdAt;

  DeliveryTripModel({
    required this.tripId,
    required this.groupId,
    this.orderIds = const [],
    this.stops = const [],
    this.dropLat,
    this.dropLng,
    this.address,
    this.customerPhone,
    this.status = 'pending',
    this.deliveryAccepted = true,
    this.deliveryRequestedAt,
    this.deliveryFee = 0,
    this.riderPayout,
    this.riderPay,
    this.routeDistanceKm,
    this.routeDurationMin,
    this.dropLegDistanceKm,
    this.dropLegDurationMin,
    this.createdAt,
  });

  int get stopCount => stops.length;
  int get pickedUpCount => stops.where((s) => s.pickedUp).length;
  int get readyCount => stops.where((s) => s.ready || s.pickedUp).length;
  double get payout => riderPay?.net ?? riderPayout ?? deliveryFee;
  bool get needsDecision => !deliveryAccepted && status == 'requested';
  bool get isActive => status != 'delivered' && status != 'cancelled';
  bool get canPickup => status == 'accepted' || status == 'picked_up';

  factory DeliveryTripModel.fromJson(Map<String, dynamic> json) =>
      DeliveryTripModel(
        tripId: json['trip_id']?.toString() ?? '',
        groupId: json['group_id']?.toString() ?? '',
        orderIds: ((json['order_ids'] as List?) ?? [])
            .map((e) => e.toString())
            .toList(),
        stops: ((json['stops'] as List?) ?? [])
            .map((e) => DeliveryStopModel.fromJson(e as Map<String, dynamic>))
            .toList(),
        dropLat: (json['drop_lat'] as num?)?.toDouble(),
        dropLng: (json['drop_lng'] as num?)?.toDouble(),
        address: json['drop_address'] as String?,
        customerPhone: json['customer_phone'] as String?,
        status: json['status']?.toString() ?? 'pending',
        deliveryAccepted: json['delivery_accepted'] as bool? ?? true,
        deliveryRequestedAt: json['delivery_requested_at']?.toString(),
        deliveryFee: (json['delivery_fee'] as num?)?.toDouble() ?? 0,
        riderPayout: (json['rider_payout'] as num?)?.toDouble(),
        riderPay: json['rider_pay'] is Map<String, dynamic>
            ? RiderPay.fromJson(json['rider_pay'] as Map<String, dynamic>)
            : null,
        routeDistanceKm: (json['route_distance_km'] as num?)?.toDouble(),
        routeDurationMin: (json['route_duration_min'] as num?)?.toDouble(),
        dropLegDistanceKm: (json['drop_leg_distance_km'] as num?)?.toDouble(),
        dropLegDurationMin: (json['drop_leg_duration_min'] as num?)?.toDouble(),
        createdAt: json['created_at']?.toString(),
      );
}
