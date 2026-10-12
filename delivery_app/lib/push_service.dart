import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:geolocator/geolocator.dart';

import 'injection.dart';
import 'core/di/api_client.dart';
import 'firebase_options.dart';

/// Firebase + device token. Call once in main, upload again after login.
/// Killed/background = system tray by Google. Open app = popup below.
class PushService {
  static bool _ready = false;
  static final FlutterLocalNotificationsPlugin _local =
      FlutterLocalNotificationsPlugin();

  static Future<void> init() async {
    try {
      await Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform);
      final messaging = FirebaseMessaging.instance;
      await messaging.requestPermission(alert: true, badge: true, sound: true);
      await messaging.setForegroundNotificationPresentationOptions(
          alert: true, badge: true, sound: true);
      const channel = AndroidNotificationChannel(
        'sopzy_orders',
        'Order updates',
        description: 'New delivery requests and news',
        importance: Importance.max,
      );
      await _local
          .resolvePlatformSpecificImplementation<
              AndroidFlutterLocalNotificationsPlugin>()
          ?.createNotificationChannel(channel);
      await _local.initialize(const InitializationSettings(
        android: AndroidInitializationSettings('@mipmap/ic_launcher'),
      ));
      FirebaseMessaging.onMessage.listen(_showPopup);
      _ready = true;
      FirebaseMessaging.onBackgroundMessage(_bgHandler);
    } catch (e) {
      debugPrint('Push init skipped: $e');
    }
  }

  static Future<void> _showPopup(RemoteMessage message) async {
    try {
      final n = message.notification;
      if (n == null) return;
      await _local.show(
        n.hashCode,
        n.title ?? 'Sopzy',
        n.body ?? '',
        const NotificationDetails(
          android: AndroidNotificationDetails(
            'sopzy_orders',
            'Order updates',
            importance: Importance.max,
            priority: Priority.high,
          ),
        ),
      );
    } catch (e) {
      debugPrint('Push popup skipped: $e');
    }
  }

  static Future<void> ensurePermission() async {
    if (!_ready) await init();
    if (!_ready) return;
    try {
      await FirebaseMessaging.instance.requestPermission(alert: true, badge: true, sound: true);
    } catch (e) {
      debugPrint('Push permission skipped: $e');
    }
  }

  static Future<void> ensureLocation() async {
    try {
      final serviceOn = await Geolocator.isLocationServiceEnabled();
      if (!serviceOn) return;
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      debugPrint('Location permission: $permission');
    } catch (e) {
      debugPrint('Location permission skipped: $e');
    }
  }

  static Future<void> uploadToken(String path) async {
    if (!_ready) return;
    try {
      final token = await FirebaseMessaging.instance.getToken();
      if (token == null || token.isEmpty) return;
      await sl<ApiClient>().init();
      await sl<ApiClient>().post(path, body: {'fcm_token': token});
    } catch (e) {
      debugPrint('Push token upload skipped: $e');
    }
  }
}

@pragma('vm:entry-point')
Future<void> _bgHandler(RemoteMessage message) async {
  debugPrint('Push received: ${message.notification?.title}');
}
