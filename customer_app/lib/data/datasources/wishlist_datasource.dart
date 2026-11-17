import '../models/models.dart';
import 'api_client.dart';

class WishlistRemoteDataSource {
  final ApiClient client;
  WishlistRemoteDataSource(this.client);

  Future<WishlistModel> getWishlist() async {
    final data = await client.get('/customer/wishlist');
    return WishlistModel.fromJson(data as Map<String, dynamic>);
  }

  Future<void> save(String kind, String refId) async {
    await client.post('/customer/wishlist', body: {'kind': kind, 'ref_id': refId});
  }

  Future<void> remove(String kind, String refId) async {
    await client.delete('/customer/wishlist/$kind/$refId');
  }

  Future<List<TopItemModel>> getTopItems() async {
    final data = await client.get('/customer/top-items');
    return (data as List)
        .map((e) => TopItemModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }
}
