import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';
import '../../data/models/delivery_order.dart';

/// Shows the rider exactly how the payout is built:
/// delivery fee - commission - TDS = net. Two decimals everywhere.
class RiderPayLine extends StatelessWidget {
  final RiderPay? pay;
  final double fallbackFee;
  final double? fallbackNet;
  final bool showPercent;
  final bool compact;

  const RiderPayLine({
    super.key,
    required this.pay,
    this.fallbackFee = 0,
    this.fallbackNet,
    this.showPercent = false,
    this.compact = false,
  });

  String _m(double value) => '₹${value.toStringAsFixed(2)}';

  @override
  Widget build(BuildContext context) {
    final p = pay;
    final net = p?.net ?? fallbackNet ?? fallbackFee;
    if (p == null) {
      return Text(
        'You get ${_m(net)}',
        style: const TextStyle(
          color: AppColors.success,
          fontSize: 14,
          fontWeight: FontWeight.w700,
        ),
      );
    }
    if (compact) {
      return Text(
        'You get ${_m(p.net)} · Fee ${_m(p.deliveryFee)} − Comm ${_m(p.commission)} − TDS ${_m(p.tds)}',
        style: const TextStyle(
          color: AppColors.success,
          fontSize: 13,
          fontWeight: FontWeight.w700,
        ),
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'You get ${_m(p.net)}',
          style: const TextStyle(
            color: AppColors.success,
            fontSize: 15,
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 2),
        Text(
          'Fee ${_m(p.deliveryFee)} − Commission ${_m(p.commission)} − TDS ${_m(p.tds)}',
          style: const TextStyle(color: AppColors.subtle, fontSize: 12),
        ),
        if (showPercent)
          Padding(
            padding: const EdgeInsets.only(top: 1),
            child: Text(
              'Commission ${p.commissionPercent.toStringAsFixed(2)}% · TDS ${p.tdsPercent.toStringAsFixed(2)}%',
              style: const TextStyle(color: AppColors.subtle, fontSize: 11),
            ),
          ),
      ],
    );
  }
}
