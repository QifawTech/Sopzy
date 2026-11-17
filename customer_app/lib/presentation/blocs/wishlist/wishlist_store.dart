import 'package:flutter/foundation.dart';
import '../../../data/datasources/wishlist_datasource.dart';

/// Tapped the Wishlist tab: screens listening to this reload their lists.
final wishlistRefreshTick = ValueNotifier<int>(0);
void requestWishlistReload() => wishlistRefreshTick.value++;

/// Heart state shared by every card. Optimistic toggle, revert on error.
class WishlistStore extends ChangeNotifier {
  final WishlistRemoteDataSource dataSource;
  WishlistStore(this.dataSource);

  final Set<String> itemIds = {};
  final Set<String> storeIds = {};
  bool loaded = false;

  bool isItemSaved(String id) => itemIds.contains(id);
  bool isStoreSaved(String id) => storeIds.contains(id);

  Future<void> load() async {
    try {
      final data = await dataSource.getWishlist();
      itemIds
        ..clear()
        ..addAll(data.items.map((i) => i.id));
      storeIds
        ..clear()
        ..addAll(data.stores.map((s) => s.id));
      loaded = true;
      notifyListeners();
    } catch (_) {
      // Not logged in or offline: hearts stay as they are.
    }
  }

  /// Returns true when the target is now saved.
  Future<bool> toggleItem(String id) => _toggle('item', id, itemIds);

  /// Returns true when the target is now saved.
  Future<bool> toggleStore(String id) => _toggle('store', id, storeIds);

  Future<bool> _toggle(String kind, String id, Set<String> set) async {
    final wasSaved = set.contains(id);
    if (wasSaved) {
      set.remove(id);
    } else {
      set.add(id);
    }
    notifyListeners();
    try {
      if (wasSaved) {
        await dataSource.remove(kind, id);
      } else {
        await dataSource.save(kind, id);
      }
      return !wasSaved;
    } catch (_) {
      if (wasSaved) {
        set.add(id);
      } else {
        set.remove(id);
      }
      notifyListeners();
      rethrow;
    }
  }
}
