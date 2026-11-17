import 'package:get_it/get_it.dart';

import '../../data/datasources/api_client.dart';

/// Limits loaded from the backend so the cart blocks a new store before
/// the quote/checkout does. Defaults match the backend defaults.
class MultiStoreConfig {
  static bool enabled = true;
  static int maxStores = 2;

  static Future<void> load() async {
    try {
      final data = await GetIt.I<ApiClient>().get(
        '/customer/multi-store/settings',
      );
      final map = data as Map<String, dynamic>;
      enabled = map['enabled'] as bool? ?? true;
      maxStores = (map['max_stores'] as num?)?.toInt() ?? 2;
      if (maxStores < 1) maxStores = 1;
    } catch (_) {}
  }
}
