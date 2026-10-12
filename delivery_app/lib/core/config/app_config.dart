import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

class AppConfig {
  static const _customUrlKey = 'custom_api_base_url';
  static String? _customUrl;

  // Temp override for local / Cloudflare testing. Removed before prod.
  static Future<void> load() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString(_customUrlKey)?.trim();
    if (saved != null && saved.isNotEmpty) {
      _customUrl = _normalize(saved);
    }
  }

  static Future<void> setCustomUrl(String url) async {
    final normalized = _normalize(url);
    _customUrl = normalized.isEmpty ? null : normalized;
    final prefs = await SharedPreferences.getInstance();
    if (_customUrl == null) {
      await prefs.remove(_customUrlKey);
    } else {
      await prefs.setString(_customUrlKey, _customUrl!);
    }
  }

  static String? get customUrl => _customUrl;

  static String _normalize(String url) {
    var u = url.trim();
    while (u.endsWith('/')) {
      u = u.substring(0, u.length - 1);
    }
    if (u.isEmpty) return '';
    if (u.endsWith('/api/v1')) return u;
    if (u.endsWith('/api')) return '$u/v1';
    return '$u/api/v1';
  }

  // For Android emulator: 10.0.2.2 maps to host's localhost (127.0.0.1:8000)
  // For Chrome/iOS simulator: use localhost
  // For physical device: use your machine's LAN IP (e.g. 192.168.x.x:8000)
  static String get _defaultUrl {
    if (kIsWeb) {
      return 'http://localhost:8000/api/v1';
    }
    return 'http://10.0.2.2:8000/api/v1';
  }

  static String get apiBaseUrl => _customUrl ?? _defaultUrl;
}

// Old tunnel URL (dead, kept for reference):
// https://regulation-groove-sample-tip.trycloudflare.com/api/v1