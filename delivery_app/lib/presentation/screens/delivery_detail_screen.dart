import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../core/theme/app_theme.dart';
import '../../data/models/delivery_order.dart';
import '../blocs/delivery_bloc.dart';
import '../widgets/rider_pay_line.dart';

class DeliveryDetailScreen extends StatefulWidget {
  final String orderId;
  const DeliveryDetailScreen({super.key, required this.orderId});

  @override
  State<DeliveryDetailScreen> createState() => _DeliveryDetailScreenState();
}

class _DeliveryDetailScreenState extends State<DeliveryDetailScreen> {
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
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Cannot open map app')));
    }
  }

  void _navigate(DeliveryOrderModel order) {
    if (order.dropLat != null && order.dropLng != null) {
      if (defaultTargetPlatform == TargetPlatform.iOS) {
        _openExternal('https://maps.apple.com/?daddr=${order.dropLat},${order.dropLng}');
      } else {
        _openExternal('geo:${order.dropLat},${order.dropLng}?q=${order.dropLat},${order.dropLng}');
      }
    } else if ((order.address ?? '').isNotEmpty) {
      _openExternal('geo:0,0?q=${Uri.encodeComponent(order.address!)}');
    }
  }

  void _call(String? phone) {
    if (phone == null || phone.isEmpty) return;
    _openExternal('tel:$phone');
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.orderId)),
      body: BlocConsumer<DeliveryBloc, DeliveryState>(
        listener: (context, state) {
          if (state is DeliveryLoaded && state.notice != null) {
            ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(state.notice!)));
            if (state.notice == 'Delivered' && mounted) Navigator.of(context).pop();
          }
        },
        builder: (context, state) {
          if (state is! DeliveryLoaded) {
            return const Center(child: CircularProgressIndicator(color: AppColors.coral));
          }
          DeliveryOrderModel? order;
          try {
            order = state.orders.firstWhere((o) => o.orderId == widget.orderId);
          } catch (_) {
            order = null;
          }
          if (order == null) {
            return const Center(child: Text('Order not found', style: TextStyle(color: AppColors.subtle)));
          }
          final o = order;
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(12)),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(o.address ?? 'Address not available',
                        style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: AppColors.navy)),
                    const SizedBox(height: 4),
                    Text('Rs.${o.orderTotal.toStringAsFixed(2)} · ${o.itemCount} items · ${o.status.replaceAll('_', ' ')}',
                        style: const TextStyle(color: AppColors.subtle, fontSize: 13)),
                    const SizedBox(height: 2),
                    Text('Pickup: ${o.storeName}',
                        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.navy)),
                    if (o.riderToStoreKm != null || o.storeToCustomerKm != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 2),
                        child: Text(
                          [
                            if (o.riderToStoreKm != null)
                              'you → store ${o.riderToStoreKm!.toStringAsFixed(2)} km',
                            if (o.storeToCustomerKm != null)
                              'store → customer ${o.storeToCustomerKm!.toStringAsFixed(2)} km',
                          ].join(' · '),
                          style: const TextStyle(fontSize: 12, color: AppColors.subtle),
                        ),
                      ),
                    const SizedBox(height: 8),
                    RiderPayLine(
                      pay: o.riderPay,
                      fallbackFee: o.deliveryFee,
                      fallbackNet: o.riderPayout,
                      showPercent: true,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              for (final i in o.items)
                ListTile(
                  dense: true,
                  contentPadding: EdgeInsets.zero,
                  title: Text(i.itemName, style: const TextStyle(fontSize: 14)),
                  subtitle: i.variant != null ? Text(i.variant!, style: const TextStyle(fontSize: 12, color: AppColors.subtle)) : null,
                  trailing: Text('x${i.quantity}', style: const TextStyle(fontWeight: FontWeight.w600)),
                ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () => _call(o.customerPhone),
                      icon: const Icon(Icons.call, size: 18),
                      label: const Text('Call'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () => _navigate(o),
                      icon: const Icon(Icons.navigation, size: 18),
                      label: const Text('Navigate'),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 20),
              const Text('Delivery OTP', style: TextStyle(fontWeight: FontWeight.w600, color: AppColors.navy)),
              const SizedBox(height: 4),
              const Text('Ask the customer for the 4-digit code.',
                  style: TextStyle(color: AppColors.subtle, fontSize: 13)),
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
                  onPressed: state.busy
                      ? null
                      : () {
                          final code = _otpController.text.trim();
                          if (code.length != 4) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text('Enter the 4-digit OTP')),
                            );
                            return;
                          }
                          context.read<DeliveryBloc>().add(DeliveryCompleted(o.orderId, code));
                        },
                  child: state.busy
                      ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                      : const Text('Mark Delivered'),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}
