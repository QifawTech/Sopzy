import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/theme/app_theme.dart';
import '../../data/models/models.dart';
import '../blocs/auth_bloc.dart';

class ActiveScreen extends StatelessWidget {
  final DeliveryPartnerModel profile;
  const ActiveScreen({super.key, required this.profile});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Sopzy Delivery'),
        actions: [
          IconButton(
            icon: const Icon(Icons.logout),
            onPressed: () {
              context.read<AuthBloc>().add(AuthLogoutRequested());
            },
          ),
        ],
      ),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                width: 100, height: 100,
                decoration: BoxDecoration(
                  color: AppColors.success.withValues(alpha: 0.1),
                  shape: BoxShape.circle,
                ),
                child: const Icon(Icons.check_circle, size: 56, color: AppColors.success),
              ),
              const SizedBox(height: 24),
              const Text('Welcome, Driver!', style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold, color: AppColors.navy)),
              const SizedBox(height: 8),
              Text('Hi ${profile.name}, your account is active.', style: const TextStyle(color: AppColors.subtle, fontSize: 15)),
              const SizedBox(height: 8),
              const Text('Available delivery features will appear here.', style: TextStyle(color: AppColors.subtle, fontSize: 14)),
              const SizedBox(height: 32),
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(12)),
                child: Column(
                  children: [
                    _InfoRow(label: 'Name', value: profile.name),
                    _InfoRow(label: 'Phone', value: profile.phone),
                    if (profile.vehicleType != null) _InfoRow(label: 'Vehicle', value: '${profile.vehicleType} ${profile.vehicleName ?? ''}'),
                    _InfoRow(label: 'Account Status', value: 'Active'),
                  ],
                ),
              ),
              const SizedBox(height: 32),
              const Icon(Icons.delivery_dining, size: 80, color: AppColors.coral),
              const SizedBox(height: 16),
              const Text('Ready to deliver!', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600, color: AppColors.navy)),
              const Text('New orders will appear here.', style: TextStyle(color: AppColors.subtle)),
            ],
          ),
        ),
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  final String label, value;
  const _InfoRow({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: const TextStyle(color: AppColors.subtle, fontSize: 14)),
          Text(value, style: const TextStyle(color: AppColors.navy, fontWeight: FontWeight.w600, fontSize: 14)),
        ],
      ),
    );
  }
}
