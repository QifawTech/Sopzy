import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../core/theme/app_theme.dart';
import '../../data/models/delivery_order.dart';
import '../blocs/delivery_bloc.dart';
import '../widgets/rider_pay_line.dart';

class TripDetailScreen extends StatefulWidget {
  final String tripId;
  const TripDetailScreen({super.key, required this.tripId});

  @override
  State<TripDetailScreen> createState() => _TripDetailScreenState();
}

class _TripDetailScreenState extends State<TripDetailScreen> {
  final _otpController = TextEditingController();

  @override
  void dispose() {
    _otpController.dispose();
    super.dispose();
  }

  Future<void> _openExternal(String url) async {
    final uri = Uri.parse(url);
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    } else if (mounted) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Cannot open map app')));
    }
  }

  void _navigate(double? lat, double? lng, String? label) {
    if (lat != null && lng != null) {
      if (defaultTargetPlatform == TargetPlatform.iOS) {
        _openExternal('https://maps.apple.com/?daddr=$lat,$lng');
      } else {
        _openExternal('geo:$lat,$lng?q=$lat,$lng');
      }
    } else if ((label ?? '').isNotEmpty) {
      _openExternal('geo:0,0?q=${Uri.encodeComponent(label!)}');
    }
  }

  void _call(String? phone) {
    if (phone == null || phone.isEmpty) return;
    _openExternal('tel:$phone');
  }

  String _statusText(String status) => status.replaceAll('_', ' ');

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.tripId)),
      body: BlocConsumer<DeliveryBloc, DeliveryState>(
        listener: (context, state) {
          if (state is DeliveryLoaded && state.notice != null) {
            ScaffoldMessenger.of(
              context,
            ).showSnackBar(SnackBar(content: Text(state.notice!)));
            if (state.notice == 'Delivered' && mounted) {
              Navigator.of(context).pop();
            }
          }
        },
        builder: (context, state) {
          if (state is! DeliveryLoaded) {
            return const Center(
              child: CircularProgressIndicator(color: AppColors.coral),
            );
          }
          DeliveryTripModel? trip;
          try {
            trip = state.trips.firstWhere((t) => t.tripId == widget.tripId);
          } catch (_) {
            trip = null;
          }
          if (trip == null) {
            return const Center(
              child: Text(
                'Trip not found',
                style: TextStyle(color: AppColors.subtle),
              ),
            );
          }
          final t = trip;
          final picked = t.pickedUpCount;
          final allPicked = t.stops.isNotEmpty && picked == t.stops.length;
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: AppColors.mutedBg,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${t.stopCount} store pickups',
                      style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w700,
                        color: AppColors.navy,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '$picked of ${t.stopCount} picked up · ${_statusText(t.status)}',
                      style: const TextStyle(
                        color: AppColors.subtle,
                        fontSize: 13,
                      ),
                    ),
                    if (t.routeDistanceKm != null || t.routeDurationMin != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Text(
                          [
                            if (t.routeDistanceKm != null)
                              '${t.routeDistanceKm!.toStringAsFixed(1)} km',
                            if (t.routeDurationMin != null)
                              '${t.routeDurationMin!.toStringAsFixed(0)} min',
                          ].join(' · '),
                          style: const TextStyle(
                            color: AppColors.subtle,
                            fontSize: 12,
                          ),
                        ),
                      ),
                    const SizedBox(height: 8),
                    RiderPayLine(
                      pay: t.riderPay,
                      fallbackFee: t.deliveryFee,
                      fallbackNet: t.riderPayout,
                      showPercent: true,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              const Text(
                'Pickup stops',
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w700,
                  color: AppColors.navy,
                ),
              ),
              const SizedBox(height: 6),
              for (var i = 0; i < t.stops.length; i++)
                _stopCard(t, t.stops[i], i, state.busy),
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: AppColors.white,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.cardBorder),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Drop to customer',
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        color: AppColors.navy,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      t.address ?? 'Address not available',
                      style: const TextStyle(
                        color: AppColors.subtle,
                        fontSize: 13,
                      ),
                    ),
                    if (t.dropLegDistanceKm != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Text(
                          '${t.dropLegDistanceKm!.toStringAsFixed(2)} km from last store',
                          style: const TextStyle(
                            color: AppColors.subtle,
                            fontSize: 12,
                          ),
                        ),
                      ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: () => _call(t.customerPhone),
                            icon: const Icon(Icons.call, size: 18),
                            label: const Text('Call'),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: () =>
                                _navigate(t.dropLat, t.dropLng, t.address),
                            icon: const Icon(Icons.navigation, size: 18),
                            label: const Text('Navigate'),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 20),
              const Text(
                'Delivery OTP',
                style: TextStyle(
                  fontWeight: FontWeight.w600,
                  color: AppColors.navy,
                ),
              ),
              const SizedBox(height: 4),
              const Text(
                'Ask the customer for the 4-digit code.',
                style: TextStyle(color: AppColors.subtle, fontSize: 13),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: _otpController,
                keyboardType: TextInputType.number,
                maxLength: 4,
                decoration: const InputDecoration(
                  hintText: '••••',
                  border: OutlineInputBorder(),
                  counterText: '',
                ),
              ),
              const SizedBox(height: 12),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.coral,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                  ),
                  onPressed: state.busy || !allPicked
                      ? null
                      : () {
                          final code = _otpController.text.trim();
                          if (code.length != 4) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(
                                content: Text('Enter the 4-digit OTP'),
                              ),
                            );
                            return;
                          }
                          context.read<DeliveryBloc>().add(
                            TripCompleted(t.tripId, code),
                          );
                        },
                  child: state.busy
                      ? const SizedBox(
                          height: 20,
                          width: 20,
                          child: CircularProgressIndicator(
                            color: Colors.white,
                            strokeWidth: 2,
                          ),
                        )
                      : Text(
                          allPicked
                              ? 'Mark Delivered'
                              : 'Pick up all ${t.stopCount} stores first',
                        ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  Widget _stopCard(
    DeliveryTripModel trip,
    DeliveryStopModel stop,
    int index,
    bool busy,
  ) {
    final done = stop.pickedUp;
    final ready = stop.ready;
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 28,
                height: 28,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: done || ready ? AppColors.success : AppColors.mutedBg,
                  shape: BoxShape.circle,
                ),
                child: done
                    ? const Icon(Icons.check, size: 16, color: Colors.white)
                    : Text(
                        '${index + 1}',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          color: ready ? Colors.white : AppColors.navy,
                        ),
                      ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      stop.storeName,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: AppColors.navy,
                      ),
                    ),
                    if (stop.legDistanceKm != null)
                      Text(
                        '${stop.legDistanceKm!.toStringAsFixed(2)} km from previous point',
                        style: const TextStyle(
                          fontSize: 11,
                          color: AppColors.subtle,
                        ),
                      ),
                  ],
                ),
              ),
              Text(
                done
                    ? 'Picked up'
                    : ready
                    ? 'Ready'
                    : 'Preparing',
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                  color: done || ready ? AppColors.success : AppColors.coral,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () =>
                      _navigate(stop.lat, stop.lng, stop.storeName),
                  icon: const Icon(Icons.navigation, size: 17),
                  label: const Text('Navigate'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.coral,
                    foregroundColor: Colors.white,
                  ),
                  onPressed: busy || !ready || done
                      ? null
                      : () => context.read<DeliveryBloc>().add(
                          TripStopPickupRequested(trip.tripId, stop.store),
                        ),
                  child: Text(done ? 'Collected' : 'Pick up'),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
