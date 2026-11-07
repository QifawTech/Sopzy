import 'package:geolocator/geolocator.dart';

/// The phone's current position, best effort, for the voice discovery call.
///
/// Same permission flow as PinSheet. It differs in one way that matters for a
/// call: it never makes the caller wait long. A fix that does not arrive within
/// [timeout] falls back to the last known position, and anything that fails --
/// GPS off, permission refused, no fix at all -- returns null rather than
/// throwing. A null location is not an error for the caller: the dish search
/// then simply ranks shops by popularity instead of distance.
class DeviceLocation {
  final Duration timeout;

  const DeviceLocation({this.timeout = const Duration(seconds: 5)});

  Future<({double lat, double lng})?> current() async {
    try {
      if (!await Geolocator.isLocationServiceEnabled()) return null;

      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        return null;
      }

      Position? pos;
      try {
        pos = await Geolocator.getCurrentPosition(
          locationSettings: LocationSettings(
            accuracy: LocationAccuracy.medium,
            timeLimit: timeout,
          ),
        );
      } catch (_) {
        pos = await Geolocator.getLastKnownPosition();
      }
      if (pos == null) return null;
      return (lat: pos.latitude, lng: pos.longitude);
    } catch (_) {
      return null;
    }
  }
}
