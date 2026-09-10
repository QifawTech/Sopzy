import 'package:flutter/foundation.dart';

class AppConfig {
  // For Android emulator: 10.0.2.2 maps to host's localhost (127.0.0.1:8000)
  // For Chrome/iOS simulator: use localhost
  // For physical device: use your machine's LAN IP (e.g. 192.168.x.x:8000)
  static String get apiBaseUrl {
    if (kIsWeb) {
      return 'http://localhost:8000/api/v1';
    }
    return 'http://10.0.2.2:8000/api/v1';
  }
}
