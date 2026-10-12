import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';
import '../../core/theme/app_theme.dart';

/// Mandatory drop-pin sheet. Opens on live GPS, tap/drag to adjust.
/// Pops a [LatLng] on confirm, null on dismiss.
class PinSheet extends StatefulWidget {
  const PinSheet({super.key});

  @override
  State<PinSheet> createState() => _PinSheetState();
}

class _PinSheetState extends State<PinSheet> {
  static const _fallback = LatLng(12.9716, 77.5946);
  LatLng? _point;
  bool _gpsOff = false;
  final _mapController = MapController();

  @override
  void initState() {
    super.initState();
    _locate();
  }

  Future<void> _locate() async {
    try {
      final serviceOn = await Geolocator.isLocationServiceEnabled();
      if (!serviceOn) {
        if (mounted) setState(() {
          _point = _fallback;
          _gpsOff = true;
        });
        return;
      }
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied || permission == LocationPermission.deniedForever) {
        if (mounted) setState(() {
          _point = _fallback;
          _gpsOff = true;
        });
        return;
      }
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.medium),
      );
      if (mounted) {
        setState(() => _point = LatLng(pos.latitude, pos.longitude));
        _mapController.move(_point!, 16);
      }
    } catch (_) {
      if (mounted) setState(() {
        _point = _fallback;
        _gpsOff = true;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('Drop your delivery pin',
                style: TextStyle(fontSize: 17, fontWeight: FontWeight.bold, color: AppColors.navy)),
            if (_gpsOff)
              const Padding(
                padding: EdgeInsets.only(top: 4),
                child: Text('GPS off — move the pin manually.',
                    style: TextStyle(color: AppColors.subtle, fontSize: 12)),
              ),
            const SizedBox(height: 12),
            SizedBox(
              height: 320,
              child: ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: FlutterMap(
                  mapController: _mapController,
                  options: MapOptions(
                    initialCenter: _point ?? _fallback,
                    initialZoom: 15,
                    onTap: (_, p) => setState(() => _point = p),
                  ),
                  children: [
                    TileLayer(
                      urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                      userAgentPackageName: 'in.sopzy.customer',
                    ),
                    MarkerLayer(
                      markers: [
                        if (_point != null)
                          Marker(
                            point: _point!,
                            width: 48,
                            height: 48,
                            child: const Icon(Icons.location_pin, size: 44, color: AppColors.coral),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),
            ElevatedButton(
              onPressed: _point == null
                  ? null
                  : () => Navigator.of(context).pop(_point),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.coral,
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(vertical: 14),
              ),
              child: const Text('Confirm Pin'),
            ),
          ],
        ),
      ),
    );
  }
}
