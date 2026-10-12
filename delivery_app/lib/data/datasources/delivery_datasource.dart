import '../../core/di/api_client.dart';
import '../models/delivery_order.dart';

class DeliveryOrderDataSource {
  final ApiClient client;
  DeliveryOrderDataSource(this.client);

  Future<List<DeliveryOrderModel>> myDeliveries() async {
    final data = await client.get('/delivery/orders');
    final list = (data as List?) ?? [];
    return list.map((e) => DeliveryOrderModel.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<void> shareLocation({required double lat, required double lng, bool? isAvailable}) async {
    await client.post('/delivery/location', body: {
      'lat': lat, 'lng': lng,
      if (isAvailable case final available?) 'is_available': available,
    });
  }

  Future<void> completeOrder({required String orderId, required String otp}) async {
    await client.post('/delivery/orders/$orderId/complete', body: {'otp': otp});
  }

  Future<void> acceptOrder(String orderId) async {
    await client.post('/delivery/orders/$orderId/accept');
  }

  Future<void> rejectOrder(String orderId) async {
    await client.post('/delivery/orders/$orderId/reject');
  }
}
