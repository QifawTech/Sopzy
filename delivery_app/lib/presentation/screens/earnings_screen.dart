import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/theme/app_theme.dart';
import '../blocs/delivery_bloc.dart';

class EarningsScreen extends StatelessWidget {
  const EarningsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.mutedBg,
      appBar: AppBar(title: const Text('Earnings')),
      body: BlocBuilder<DeliveryBloc, DeliveryState>(
        builder: (context, state) {
          if (state is! DeliveryLoaded) {
            return const Center(
              child: CircularProgressIndicator(color: AppColors.coral),
            );
          }
          final doneOrders = state.orders
              .where((o) => o.status == 'delivered')
              .toList();
          final doneTrips = state.trips
              .where((t) => t.status == 'delivered')
              .toList();
          final total =
              doneOrders.fold(0.0, (s, o) => s + o.payout) +
              doneTrips.fold(0.0, (s, t) => s + t.payout);

          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 120),
            children: [
              Container(
                padding: const EdgeInsets.all(24),
                decoration: BoxDecoration(
                  color: AppColors.white,
                  borderRadius: BorderRadius.circular(26),
                  border: Border.all(color: AppColors.cardBorder),
                ),
                child: Column(
                  children: [
                    const Text(
                      'Total earned',
                      style: TextStyle(
                        color: AppColors.subtle,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      '₹${total.toStringAsFixed(2)}',
                      style: const TextStyle(
                        fontSize: 40,
                        fontWeight: FontWeight.w900,
                        color: AppColors.navy,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      '${doneOrders.length + doneTrips.length} completed deliveries',
                      style: const TextStyle(
                        color: AppColors.subtle,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 24),
              const Text(
                'Recent payouts',
                style: TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w800,
                  color: AppColors.navy,
                ),
              ),
              const SizedBox(height: 12),
              for (final o in doneOrders.take(20))
                Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    title: Text(
                      o.orderId,
                      style: const TextStyle(fontWeight: FontWeight.w600),
                    ),
                    subtitle: o.riderPay == null
                        ? null
                        : Text(
                            'Fee ₹${o.riderPay!.deliveryFee.toStringAsFixed(2)} − Commission ₹${o.riderPay!.commission.toStringAsFixed(2)} − TDS ₹${o.riderPay!.tds.toStringAsFixed(2)}',
                            style: const TextStyle(
                              color: AppColors.subtle,
                              fontSize: 11,
                            ),
                          ),
                    trailing: Text(
                      '₹${o.payout.toStringAsFixed(2)}',
                      style: const TextStyle(
                        color: AppColors.success,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}
