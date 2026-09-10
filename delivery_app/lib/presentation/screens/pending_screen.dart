import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/theme/app_theme.dart';
import '../../data/models/models.dart';
import '../blocs/auth_bloc.dart';

class PendingScreen extends StatelessWidget {
  final DeliveryPartnerModel profile;
  const PendingScreen({super.key, required this.profile});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                width: 100, height: 100,
                decoration: BoxDecoration(
                  color: AppColors.warning.withValues(alpha: 0.1),
                  shape: BoxShape.circle,
                ),
                child: const Icon(Icons.hourglass_empty, size: 48, color: AppColors.warning),
              ),
              const SizedBox(height: 24),
              const Text('Application Submitted', style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold, color: AppColors.navy)),
              const SizedBox(height: 8),
              const Text('Your account is under review.', textAlign: TextAlign.center, style: TextStyle(color: AppColors.subtle, fontSize: 15)),
              const SizedBox(height: 8),
              const Text('Our team will verify your documents and activate your account shortly.', textAlign: TextAlign.center, style: TextStyle(color: AppColors.subtle, fontSize: 14)),
              const SizedBox(height: 32),
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(12)),
                child: Column(
                  children: [
                    _InfoRow(label: 'Name', value: profile.name),
                    _InfoRow(label: 'Phone', value: profile.phone),
                    _InfoRow(label: 'Email', value: profile.email),
                    if (profile.vehicleType != null) _InfoRow(label: 'Vehicle', value: '${profile.vehicleType} ${profile.vehicleName ?? ''}'),
                    _InfoRow(label: 'Status', value: profile.isApproved ? 'Approved' : 'Pending Approval'),
                  ],
                ),
              ),
              const SizedBox(height: 24),
              TextButton(
                onPressed: () {
                  context.read<AuthBloc>().add(AuthLogoutRequested());
                },
                child: const Text('Logout', style: TextStyle(color: AppColors.danger)),
              ),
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
