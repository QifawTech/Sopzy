import 'package:flutter/material.dart';
import '../../core/widgets/toast.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/config/sopzy_links.dart';
import '../../core/theme/app_theme.dart';

class HelpSupportScreen extends StatelessWidget {
  const HelpSupportScreen({super.key});

  Future<void> _open(BuildContext context, Uri uri) async {
    final messenger = ScaffoldMessenger.of(context);
    final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (!opened) {
      showAppToast(context, 'Could not open this app');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Help & Support')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(20),
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [
                  AppColors.navy,
                  Color.lerp(AppColors.navy, AppColors.coral, 0.35)!,
                ],
              ),
            ),
            child: const Row(
              children: [
                Icon(
                  Icons.support_agent_rounded,
                  color: Colors.white,
                  size: 42,
                ),
                SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'We are here to help',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 18,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      SizedBox(height: 3),
                      Text(
                        'Reach the Sopzy support team',
                        style: TextStyle(color: Colors.white70, fontSize: 13),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),
          _SupportTile(
            icon: Icons.call_outlined,
            title: 'Call support',
            subtitle: SopzyLinks.supportPhoneDisplay,
            onTap: () =>
                _open(context, Uri.parse('tel:${SopzyLinks.supportPhone}')),
          ),
          _SupportTile(
            icon: Icons.chat_outlined,
            title: 'WhatsApp',
            subtitle: 'Chat with us on WhatsApp',
            onTap: () => _open(context, Uri.parse(SopzyLinks.whatsapp)),
          ),
          _SupportTile(
            icon: Icons.mail_outline,
            title: 'Email',
            subtitle: SopzyLinks.supportEmail,
            onTap: () =>
                _open(context, Uri.parse('mailto:${SopzyLinks.supportEmail}')),
          ),
          const SizedBox(height: 14),
          const Center(
            child: Text(
              'Support hours: 7 AM to 11 PM IST',
              style: TextStyle(fontSize: 12, color: AppColors.subtle),
            ),
          ),
        ],
      ),
    );
  }
}

class _SupportTile extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;
  const _SupportTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.cardBorder),
      ),
      clipBehavior: Clip.antiAlias,
      child: Material(
        color: Colors.transparent,
        child: ListTile(
          contentPadding: const EdgeInsets.symmetric(
            horizontal: 16,
            vertical: 6,
          ),
          leading: Container(
            width: 42,
            height: 42,
            decoration: BoxDecoration(
              color: AppColors.coral.withValues(alpha: 0.1),
              shape: BoxShape.circle,
            ),
            child: Icon(icon, color: AppColors.coral),
          ),
          title: Text(
            title,
            style: const TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w700,
              color: AppColors.navy,
            ),
          ),
          subtitle: Text(
            subtitle,
            style: const TextStyle(fontSize: 13, color: AppColors.subtle),
          ),
          trailing: const Icon(
            Icons.open_in_new,
            size: 18,
            color: AppColors.subtle,
          ),
          onTap: onTap,
        ),
      ),
    );
  }
}
