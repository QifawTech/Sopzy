import '../../core/di/api_client.dart';
import '../models/delivery_order.dart';

class DeliveryOrderDataSource {
  final ApiClient client;
  DeliveryOrderDataSource(this.client);

  Future<List<DeliveryOrderModel>> myDeliveries() async {
    final data = await client.get('/delivery/orders');
    final list = (data as List?) ?? [];
    return list
        .map((e) => DeliveryOrderModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<void> shareLocation({
    required double lat,
    required double lng,
    bool? isAvailable,
  }) async {
    await client.post(
      '/delivery/location',
      body: {
        'lat': lat,
        'lng': lng,
        if (isAvailable case final available?) 'is_available': available,
      },
    );
  }

  Future<void> completeOrder({
    required String orderId,
    required String otp,
  }) async {
    await client.post('/delivery/orders/$orderId/complete', body: {'otp': otp});
  }

  Future<void> acceptOrder(String orderId) async {
    await client.post('/delivery/orders/$orderId/accept');
  }

  Future<void> rejectOrder(String orderId) async {
    await client.post('/delivery/orders/$orderId/reject');
  }

  Future<List<DeliveryTripModel>> myTrips() async {
    final data = await client.get('/delivery/trips');
    final list = (data as List?) ?? [];
    return list
        .map((e) => DeliveryTripModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<void> acceptTrip(String tripId) async {
    await client.post('/delivery/trips/$tripId/accept');
  }

  Future<void> rejectTrip(String tripId) async {
    await client.post('/delivery/trips/$tripId/reject');
  }

  Future<void> pickupTripStop({
    required String tripId,
    required String stopId,
  }) async {
    await client.post('/delivery/trips/$tripId/stops/$stopId/pickup');
  }

  Future<void> completeTrip({
    required String tripId,
    required String otp,
  }) async {
    await client.post('/delivery/trips/$tripId/complete', body: {'otp': otp});
  }
}
