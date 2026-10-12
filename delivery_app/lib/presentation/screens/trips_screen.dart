import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/theme/app_theme.dart';
import '../blocs/delivery_bloc.dart';
import 'delivery_detail_screen.dart';

class TripsScreen extends StatelessWidget {
  const TripsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('My Trips')),
      body: BlocBuilder<DeliveryBloc, DeliveryState>(
        builder: (context, state) {
          if (state is! DeliveryLoaded) {
            return ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: 4,
              itemBuilder: (_, _) => Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(height: 16, width: 140, decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(6))),
                      const SizedBox(height: 8),
                      Container(height: 12, width: double.infinity, decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(6))),
                    ],
                  ),
                ),
              ),
            );
          }
          final active = state.orders.where((o) => o.status != 'delivered' && o.status != 'cancelled' && o.status != 'rejected').toList();
          final done = state.orders.where((o) => o.status == 'delivered').toList();
          if (active.isEmpty && done.isEmpty) {
            return const Center(child: Text('No trips yet', style: TextStyle(color: AppColors.subtle)));
          }
          return RefreshIndicator(
            color: AppColors.coral,
            onRefresh: () async => context.read<DeliveryBloc>().add(DeliveriesLoadRequested()),
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                if (active.isNotEmpty) ...[
                  const Text('Active', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: AppColors.navy)),
                  const SizedBox(height: 8),
                  for (final o in active)
                    Card(
                      child: ListTile(
                        title: Text(o.orderId, style: const TextStyle(fontWeight: FontWeight.w600)),
                        subtitle: Text('${o.itemCount} items · Rs.${o.orderTotal.toStringAsFixed(0)} · ${o.status.replaceAll('_', ' ')}'),
                        trailing: const Icon(Icons.chevron_right),
                        onTap: () => Navigator.of(context).push(
                          MaterialPageRoute(builder: (_) => DeliveryDetailScreen(orderId: o.orderId)),
                        ),
                      ),
                    ),
                  const SizedBox(height: 16),
                ],
                if (done.isNotEmpty) ...[
                  const Text('Delivered', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: AppColors.navy)),
                  const SizedBox(height: 8),
                  for (final o in done.take(20))
                    ListTile(
                      title: Text(o.orderId, style: const TextStyle(color: AppColors.subtle)),
                      trailing: Text('Rs.${o.payout.toStringAsFixed(0)}',
                          style: const TextStyle(color: AppColors.success, fontWeight: FontWeight.w700)),
                    ),
                ],
              ],
            ),
          );
        },
      ),
    );
  }
}
