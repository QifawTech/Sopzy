import 'dart:async';
import 'dart:convert';

import 'package:flutter_foreground_task/flutter_foreground_task.dart';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

/// Background entry point for the live-location foreground service.
/// Posts rider GPS every minute even when the app is swiped away,
/// so the server sees him fresh and auto-orders keep coming.
@pragma('vm:entry-point')
void startLocationTask() {
  FlutterForegroundTask.setTaskHandler(_LocationTaskHandler());
}

class _LocationTaskHandler extends TaskHandler {
  @override
  Future<void> onStart(DateTime timestamp, TaskStarter starter) async {}

  @override
  Future<void> onRepeatEvent(DateTime timestamp) async {
    await _postBeat();
  }

  @override
  Future<void> onDestroy(DateTime timestamp, bool isTimeout) async {}
}

String _normalizeBase(String url) {
  var u = url.trim();
  while (u.endsWith('/')) {
    u = u.substring(0, u.length - 1);
  }
  if (u.isEmpty) return '';
  if (u.endsWith('/api/v1')) return u;
  if (u.endsWith('/api')) return '$u/v1';
  return '$u/api/v1';
}

Future<void> _postBeat() async {
  try {
    final prefs = await SharedPreferences.getInstance();
    final token = prefs.getString('delivery_access_token');
    if (token == null || token.isEmpty) return;
    final custom = prefs.getString('custom_api_base_url')?.trim() ?? '';
    final base = custom.isNotEmpty
        ? _normalizeBase(custom)
        : 'http://10.0.2.2:8000/api/v1';
    if (base.isEmpty) return;
    if (!await Geolocator.isLocationServiceEnabled()) return;
    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied ||
        permission == LocationPermission.deniedForever) {
      return;
    }
    final pos = await Geolocator.getCurrentPosition(
      locationSettings:
          const LocationSettings(accuracy: LocationAccuracy.medium),
    ).timeout(const Duration(seconds: 25));
    await http
        .post(
          Uri.parse('$base/delivery/location'),
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer $token',
          },
          body: jsonEncode({'lat': pos.latitude, 'lng': pos.longitude}),
        )
        .timeout(const Duration(seconds: 15));
  } catch (_) {}
}

void initLocationService() {
  FlutterForegroundTask.init(
    androidNotificationOptions: AndroidNotificationOptions(
      channelId: 'sopzy_location',
      channelName: 'Live location',
      channelDescription: 'Shares rider GPS with customers while Available.',
    ),
    iosNotificationOptions: const IOSNotificationOptions(showNotification: false),
    foregroundTaskOptions: ForegroundTaskOptions(
      eventAction: ForegroundTaskEventAction.repeat(60000),
      autoRunOnBoot: false,
      allowWakeLock: true,
      allowWifiLock: true,
    ),
  );
}
