import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/theme/app_theme.dart';
import '../blocs/auth_bloc.dart';
import 'edit_profile_screen.dart';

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
      appBar: AppBar(title: const Text('Account')),
      body: BlocBuilder<AuthBloc, AuthState>(
        builder: (context, state) {
          final profile = state is AuthAuthenticated ? state.profile : null;
          final avatar = _avatar(profile?.profileImage);
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              const SizedBox(height: 12),
              Center(
                child: ClipOval(
                  child: Container(
                    width: 96,
                    height: 96,
                    color: AppColors.mutedBg,
                    child: avatar == null
                        ? const Icon(Icons.person, size: 48, color: AppColors.coral)
                        : Image(image: avatar, fit: BoxFit.fitHeight, alignment: Alignment.center),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Center(
                child: Text(
                  profile?.name ?? 'Rider',
                  style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AppColors.navy),
                ),
              ),
              if (profile?.email != null)
                Center(child: Text(profile!.email, style: const TextStyle(color: AppColors.subtle))),
              const SizedBox(height: 16),
              if (profile != null)
                Center(
                  child: OutlinedButton.icon(
                    onPressed: () async {
                      final changed = await Navigator.of(context).push<bool>(
                        MaterialPageRoute(builder: (_) => EditProfileScreen(profile: profile)),
                      );
                      if (changed == true && context.mounted) {
                        context.read<AuthBloc>().add(AuthCheckRequested());
                      }
                    },
                    icon: const Icon(Icons.edit_outlined, size: 16),
                    label: const Text('Edit profile'),
                  ),
                ),
              const SizedBox(height: 24),
              _InfoRow(icon: Icons.phone_outlined, label: 'Phone', value: profile?.phone ?? '-'),
              _InfoRow(
                icon: Icons.delivery_dining_outlined,
                label: 'Vehicle',
                value: profile?.vehicleName ?? profile?.vehicleType ?? '-',
              ),
              const SizedBox(height: 16),
              Card(
                child: ListTile(
                  leading: const Icon(Icons.logout, color: AppColors.danger),
                  title: const Text('Logout'),
                  onTap: () => context.read<AuthBloc>().add(AuthLogoutRequested()),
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
  const _InfoRow({required this.icon, required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        leading: Icon(icon, color: AppColors.coral),
        title: Text(label, style: const TextStyle(fontSize: 12, color: AppColors.subtle)),
        subtitle: Text(value, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppColors.navy)),
      ),
    );
  }
}
