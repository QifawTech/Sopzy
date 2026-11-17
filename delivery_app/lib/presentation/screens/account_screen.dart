import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/theme/app_theme.dart';
import '../blocs/auth_bloc.dart';
import 'edit_profile_screen.dart';
import 'refer_earn_screen.dart';

class AccountScreen extends StatelessWidget {
  const AccountScreen({super.key});

  ImageProvider? _avatar(String? raw) {
    if (raw == null || raw.isEmpty) return null;
    try {
      if (raw.startsWith('data:image')) {
        return MemoryImage(base64Decode(raw.split(',').last));
      }
      return NetworkImage(raw);
    } catch (_) {
      return null;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.mutedBg,
      appBar: AppBar(title: const Text('My Profile')),
      body: BlocBuilder<AuthBloc, AuthState>(
        builder: (context, state) {
          final profile = state is AuthAuthenticated ? state.profile : null;
          final avatar = _avatar(profile?.profileImage);
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 20, 16, 120),
            children: [
              Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  color: AppColors.white,
                  borderRadius: BorderRadius.circular(24),
                  border: Border.all(color: AppColors.cardBorder),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.04),
                      blurRadius: 20,
                      offset: const Offset(0, 8),
                    ),
                  ],
                ),
                child: Row(
                  children: [
                    ClipOval(
                      child: Container(
                        width: 72,
                        height: 72,
                        color: AppColors.mutedBg,
                        child: avatar == null
                            ? const Icon(
                                Icons.person,
                                size: 36,
                                color: AppColors.coral,
                              )
                            : Image(
                                image: avatar,
                                fit: BoxFit.cover,
                                alignment: Alignment.center,
                              ),
                      ),
                    ),
                    const SizedBox(width: 16),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            profile?.name ?? 'Rider',
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w800,
                              color: AppColors.navy,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            profile?.email ?? 'rider@sopzy.in',
                            style: const TextStyle(
                              fontSize: 13,
                              color: AppColors.subtle,
                            ),
                          ),
                          if (profile?.phone != null) ...[
                            const SizedBox(height: 2),
                            Text(
                              profile!.phone,
                              style: const TextStyle(
                                fontSize: 12,
                                color: AppColors.subtle,
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              if (profile != null)
                SizedBox(
                  width: double.infinity,
                  child: OutlinedButton.icon(
                    onPressed: () async {
                      final changed = await Navigator.of(context).push<bool>(
                        MaterialPageRoute(
                          builder: (_) => EditProfileScreen(profile: profile),
                        ),
                      );
                      if (changed == true && context.mounted) {
                        context.read<AuthBloc>().add(AuthCheckRequested());
                      }
                    },
                    style: OutlinedButton.styleFrom(
                      backgroundColor: AppColors.white,
                      foregroundColor: AppColors.navy,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(16),
                      ),
                      side: const BorderSide(color: AppColors.cardBorder),
                    ),
                    icon: const Icon(
                      Icons.edit_outlined,
                      size: 18,
                      color: AppColors.coral,
                    ),
                    label: const Text(
                      'Edit profile',
                      style: TextStyle(fontWeight: FontWeight.w700),
                    ),
                  ),
                ),
              const SizedBox(height: 24),
              const Text(
                'Vehicle & Details',
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w800,
                  color: AppColors.navy,
                ),
              ),
              const SizedBox(height: 10),
              Container(
                decoration: BoxDecoration(
                  color: AppColors.white,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: AppColors.cardBorder),
                ),
                child: Column(
                  children: [
                    _InfoRow(
                      icon: Icons.phone_outlined,
                      label: 'Phone number',
                      value: profile?.phone ?? '-',
                    ),
                    const Divider(height: 1, color: AppColors.cardBorder),
                    _InfoRow(
                      icon: Icons.delivery_dining_outlined,
                      label: 'Vehicle',
                      value:
                          profile?.vehicleName ??
                          profile?.vehicleType ??
                          'Not specified',
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 24),
              const Text(
                'Rewards',
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w800,
                  color: AppColors.navy,
                ),
              ),
              const SizedBox(height: 10),
              Container(
                decoration: BoxDecoration(
                  color: AppColors.white,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: AppColors.cardBorder),
                ),
                child: Material(
                  color: Colors.transparent,
                  child: ListTile(
                    leading: const Icon(
                      Icons.card_giftcard_outlined,
                      color: AppColors.coral,
                    ),
                    title: const Text(
                      'Refer & Earn',
                      style: TextStyle(fontWeight: FontWeight.w700),
                    ),
                    subtitle: const Text('Invite a rider and earn a bonus'),
                    trailing: const Icon(
                      Icons.chevron_right_rounded,
                      color: AppColors.subtle,
                    ),
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => const ReferEarnScreen(),
                      ),
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 24),
              const Text(
                'Preferences',
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w800,
                  color: AppColors.navy,
                ),
              ),
              const SizedBox(height: 10),
              Container(
                decoration: BoxDecoration(
                  color: AppColors.white,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: AppColors.cardBorder),
                ),
                child: Column(
                  children: [
                    _InfoRow(
                      icon: Icons.notifications_outlined,
                      label: 'Push notifications',
                      value: 'Enabled',
                    ),
                    const Divider(height: 1, color: AppColors.cardBorder),
                    _InfoRow(
                      icon: Icons.location_on_outlined,
                      label: 'Live Location Access',
                      value: 'Always allowed',
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 24),
              Container(
                decoration: BoxDecoration(
                  color: AppColors.white,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: AppColors.cardBorder),
                ),
                child: Material(
                  color: Colors.transparent,
                  child: ListTile(
                    leading: const Icon(
                      Icons.logout_rounded,
                      color: AppColors.danger,
                    ),
                    title: const Text(
                      'Logout',
                      style: TextStyle(
                        fontWeight: FontWeight.w700,
                        color: AppColors.danger,
                      ),
                    ),
                    trailing: const Icon(
                      Icons.chevron_right_rounded,
                      color: AppColors.subtle,
                    ),
                    onTap: () =>
                        context.read<AuthBloc>().add(AuthLogoutRequested()),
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

class _InfoRow extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;
  const _InfoRow({
    required this.icon,
    required this.label,
    required this.value,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      child: Row(
        children: [
          Icon(icon, size: 20, color: AppColors.subtle),
          const SizedBox(width: 14),
          Text(
            label,
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: AppColors.navy,
            ),
          ),
          const Spacer(),
          Text(
            value,
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w700,
              color: AppColors.subtle,
            ),
          ),
        ],
      ),
    );
  }
}
