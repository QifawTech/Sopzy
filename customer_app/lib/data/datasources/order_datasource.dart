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
    final data = await client.post('/customer/orders', body: {
      'store': storeId,
      'items': items,
      'order_total': orderTotal,
      'payment_method': 'upi',
      'order_type': 'app',
      'status': 'pending',
      'payment_status': 'unpaid',
      'customer_phone': phone,
      'wallet_amount': walletUse,
      if (couponCode != null && couponCode.isNotEmpty) 'coupon_code': couponCode,
      if (deliveryCouponCode != null && deliveryCouponCode.isNotEmpty)
        'delivery_coupon_code': deliveryCouponCode,
      'restaurant_service': {
        'method': 'delivery',
        'location': {'lat': lat, 'lng': lng, 'address': address},
      },
    });
    return CustomerOrderModel.fromJson(data as Map<String, dynamic>);
  }

  Future<List<CustomerOrderModel>> myOrders() async {
    final data = await client.get('/customer/orders');
    final list = (data as List?) ?? [];
    return list.map((e) => CustomerOrderModel.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<CustomerOrderModel> orderDetail(String orderId) async {
    final data = await client.get('/customer/orders/$orderId');
    return CustomerOrderModel.fromJson(data as Map<String, dynamic>);
  }

  Future<Map<String, dynamic>> tspPay(String orderId) async {
    final data = await client.post('/customer/tsp-pay', body: {
      'order_id': orderId,
    });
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
    final data = await client.post('/customer/shop-checkout', body: {
      'store': storeId,
      'items': items,
      'order_total': orderTotal,
      'payment_method': 'upi',
      'order_type': 'app',
      'status': 'pending',
      'payment_status': 'unpaid',
      'customer_phone': phone,
      'wallet_amount': walletUse,
      if (couponCode != null && couponCode.isNotEmpty) 'coupon_code': couponCode,
      if (deliveryCouponCode != null && deliveryCouponCode.isNotEmpty)
        'delivery_coupon_code': deliveryCouponCode,
      'restaurant_service': {
        'method': 'delivery',
        'location': {'lat': lat, 'lng': lng, 'address': address},
      },
    });
    return data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> tspOrder(String ref) async {
    final data = await client.get('/customer/tsp-order/$ref');
    return data as Map<String, dynamic>;
  }
}
