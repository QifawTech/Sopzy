import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';

class LocationPrefs {
  static const _keyAddress = 'delivery_address';
  static const _keyLat = 'delivery_lat';
  static const _keyLng = 'delivery_lng';
  static const _keyLabel = 'delivery_label';
  static const _keyRecent = 'recent_searches';

  static const _keyCartAddress = 'cart_delivery_address';
  static const _keyCartLat = 'cart_delivery_lat';
  static const _keyCartLng = 'cart_delivery_lng';
  static const _keyCartLabel = 'cart_delivery_label';
  static const _keyCartSubtitle = 'cart_delivery_subtitle';
  static const _keyCartBase = 'cart_delivery_base';

  static Future<String?> address() async =>
      (await SharedPreferences.getInstance()).getString(_keyAddress);

  static Future<String?> label() async =>
      (await SharedPreferences.getInstance()).getString(_keyLabel);

  static Future<double?> lat() async =>
      (await SharedPreferences.getInstance()).getDouble(_keyLat);

  static Future<double?> lng() async =>
      (await SharedPreferences.getInstance()).getDouble(_keyLng);

  static Future<String?> subtitle() async =>
      (await SharedPreferences.getInstance()).getString(_keySubtitle);

  static const _keySubtitle = 'delivery_subtitle';

  static Future<void> save({
    required String address,
    double? lat,
    double? lng,
    String? label,
    String? subtitle,
  }) async {
    final p = await SharedPreferences.getInstance();
    await p.setString(_keyAddress, address);
    if (lat != null) await p.setDouble(_keyLat, lat);
    if (lng != null) await p.setDouble(_keyLng, lng);
    if (label != null) await p.setString(_keyLabel, label);
    if (subtitle != null) await p.setString(_keySubtitle, subtitle);
  }

  static Future<List<Map<String, dynamic>>> recents() async {
    final p = await SharedPreferences.getInstance();
    final raw = p.getString(_keyRecent);
    if (raw == null || raw.isEmpty) return const [];
    try {
      final list = jsonDecode(raw) as List<dynamic>;
      return list.map((e) => (e as Map).cast<String, dynamic>()).toList();
    } catch (_) {
      return const [];
    }
  }

  static Future<void> addRecent({
    required String label,
    required String subtitle,
    double? lat,
    double? lng,
  }) async {
    if (label.trim().isEmpty) return;
    final p = await SharedPreferences.getInstance();
    final list = [...await recents()];
    list.removeWhere(
      (e) => e['label'] == label && e['subtitle'] == subtitle,
    );
    list.insert(0, {
      'label': label,
      'subtitle': subtitle,
      'lat': lat,
      'lng': lng,
    });
    if (list.length > 5) list.removeRange(5, list.length);
    await p.setString(_keyRecent, jsonEncode(list));
  }

  static Future<String?> cartAddress() async =>
      (await SharedPreferences.getInstance()).getString(_keyCartAddress);

  static Future<double?> cartLat() async =>
      (await SharedPreferences.getInstance()).getDouble(_keyCartLat);

  static Future<double?> cartLng() async =>
      (await SharedPreferences.getInstance()).getDouble(_keyCartLng);

  static Future<String?> cartLabel() async =>
      (await SharedPreferences.getInstance()).getString(_keyCartLabel);

  static Future<String?> cartBase() async =>
      (await SharedPreferences.getInstance()).getString(_keyCartBase);

  static Future<void> saveCart({
    required String address,
    required double lat,
    required double lng,
    required String label,
    String? subtitle,
    required String base,
  }) async {
    final p = await SharedPreferences.getInstance();
    await p.setString(_keyCartAddress, address);
    await p.setDouble(_keyCartLat, lat);
    await p.setDouble(_keyCartLng, lng);
    await p.setString(_keyCartLabel, label);
    if (subtitle != null) await p.setString(_keyCartSubtitle, subtitle);
    await p.setString(_keyCartBase, base);
  }

  static Future<void> clearCart() async {
    final p = await SharedPreferences.getInstance();
    await p.remove(_keyCartAddress);
    await p.remove(_keyCartLat);
    await p.remove(_keyCartLng);
    await p.remove(_keyCartLabel);
    await p.remove(_keyCartSubtitle);
    await p.remove(_keyCartBase);
  }

  static Future<void> clear() async {
    final p = await SharedPreferences.getInstance();
    await p.remove(_keyAddress);
    await p.remove(_keyLat);
    await p.remove(_keyLng);
    await p.remove(_keyLabel);
    await p.remove(_keySubtitle);
  }
}
