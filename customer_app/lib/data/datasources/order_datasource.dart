import '../models/order_models.dart';
import 'api_client.dart';

class OrderRemoteDataSource {
  final ApiClient client;
  OrderRemoteDataSource(this.client);

  Future<CustomerOrderModel> placeOrder({
    required String storeId,
    required List<Map<String, dynamic>> items,
    required double orderTotal,
    required String address,
    required String phone,
    required double lat,
    required double lng,
    double walletUse = 0,
    String? couponCode,
    String? deliveryCouponCode,
  }) async {
    final data = await client.post(
      '/customer/orders',
      body: {
        'store': storeId,
        'items': items,
        'order_total': orderTotal,
        'payment_method': 'upi',
        'order_type': 'app',
        'status': 'pending',
        'payment_status': 'unpaid',
        'customer_phone': phone,
        'wallet_amount': walletUse,
        if (couponCode != null && couponCode.isNotEmpty)
          'coupon_code': couponCode,
        if (deliveryCouponCode != null && deliveryCouponCode.isNotEmpty)
          'delivery_coupon_code': deliveryCouponCode,
        'restaurant_service': {
          'method': 'delivery',
          'location': {'lat': lat, 'lng': lng, 'address': address},
        },
      },
    );
    return CustomerOrderModel.fromJson(data as Map<String, dynamic>);
  }

  Future<List<CustomerOrderModel>> myOrders() async {
    final data = await client.get('/customer/order-cards');
    final list = (data as List?) ?? [];
    return list
        .map((e) => CustomerOrderModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<Map<String, int?>> rateOrder(
    String orderId, {
    int? food,
    int? delivery,
  }) async {
    final data = await client.post(
      '/customer/orders/$orderId/rate',
      body: {
        if (food != null) 'food': food,
        if (delivery != null) 'delivery': delivery,
      },
    );
    final m = data as Map<String, dynamic>;
    return {
      'food': (m['food_rating'] as num?)?.toInt(),
      'delivery': (m['delivery_rating'] as num?)?.toInt(),
    };
  }

  Future<List<Map<String, dynamic>>> rateItems(
    String orderId,
    List<Map<String, dynamic>> ratings,
  ) async {
    final data = await client.post(
      '/customer/orders/$orderId/rate-items',
      body: {'ratings': ratings},
    );
    return ((data as Map<String, dynamic>)['rated'] as List? ?? [])
        .map((e) => (e as Map<String, dynamic>))
        .toList();
  }

  Future<CustomerOrderModel> orderDetail(String orderId) async {
    final data = await client.get('/customer/orders/$orderId/full');
    return CustomerOrderModel.fromJson(data as Map<String, dynamic>);
  }

  Future<Map<String, dynamic>> tspPay(String orderId) async {
    final data = await client.post(
      '/customer/tsp-pay',
      body: {'order_id': orderId},
    );
    return data as Map<String, dynamic>;
  }

  Future<String> tspStatus(String ref) async {
    final data = await client.get('/customer/tsp-status/$ref');
    return (data as Map<String, dynamic>)['state']?.toString() ?? 'PENDING';
  }

  Future<Map<String, dynamic>> shopCheckout({
    required String storeId,
    required List<Map<String, dynamic>> items,
    required double orderTotal,
    required String address,
    required String phone,
    required double lat,
    required double lng,
    double walletUse = 0,
    String? couponCode,
    String? deliveryCouponCode,
  }) async {
    final data = await client.post(
      '/customer/shop-checkout',
      body: {
        'store': storeId,
        'items': items,
        'order_total': orderTotal,
        'payment_method': 'upi',
        'order_type': 'app',
        'status': 'pending',
        'payment_status': 'unpaid',
        'customer_phone': phone,
        'wallet_amount': walletUse,
        if (couponCode != null && couponCode.isNotEmpty)
          'coupon_code': couponCode,
        if (deliveryCouponCode != null && deliveryCouponCode.isNotEmpty)
          'delivery_coupon_code': deliveryCouponCode,
        'restaurant_service': {
          'method': 'delivery',
          'location': {'lat': lat, 'lng': lng, 'address': address},
        },
      },
    );
    return data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> tspOrder(String ref) async {
    final data = await client.get('/customer/tsp-order/$ref');
    return data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> multiQuote({
    required List<String> storeIds,
    required double lat,
    required double lng,
  }) async {
    final data = await client.post(
      '/customer/multi-store/quote',
      body: {'store_ids': storeIds, 'lat': lat, 'lng': lng},
    );
    return data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> multiCheckout({
    required Map<String, List<Map<String, dynamic>>> stores,
    required String address,
    required String phone,
    required double lat,
    required double lng,
    double walletUse = 0,
  }) async {
    final data = await client.post(
      '/customer/multi-store/checkout',
      body: {
        'stores': stores.entries
            .map((e) => {'store_id': e.key, 'items': e.value})
            .toList(),
        'lat': lat,
        'lng': lng,
        'address': address,
        'phone': phone,
        'wallet_amount': walletUse,
      },
    );
    return data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> tspGroup(String ref) async {
    final data = await client.get('/customer/tsp-group/$ref');
    return data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> groupDetail(String groupId) async {
    final data = await client.get('/customer/order-groups/$groupId');
    return data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> groupRoute(String groupId) async {
    final data = await client.get('/customer/order-groups/$groupId/route');
    return data as Map<String, dynamic>;
  }

  Future<List<Map<String, dynamic>>> myGroups() async {
    final data = await client.get('/customer/order-groups');
    return ((data as List?) ?? [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
  }
}
