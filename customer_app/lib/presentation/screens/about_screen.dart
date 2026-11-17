import 'package:flutter/material.dart';
import '../../core/widgets/toast.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/config/sopzy_links.dart';
import '../../core/theme/app_theme.dart';

class AboutScreen extends StatefulWidget {
  const AboutScreen({super.key});

  @override
  State<AboutScreen> createState() => _AboutScreenState();
}

class _AboutScreenState extends State<AboutScreen> {
  String _version = '';

  @override
  void initState() {
    super.initState();
    _loadVersion();
  }

  Future<void> _loadVersion() async {
    try {
      final info = await PackageInfo.fromPlatform();
      if (!mounted) return;
      setState(() {
        _version = info.buildNumber.isEmpty
            ? info.version
            : '${info.version} (${info.buildNumber})';
      });
    } catch (_) {}
  }

  Future<void> _open(Uri uri) async {
    final messenger = ScaffoldMessenger.of(context);
    final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (!opened) {
      showAppToast(context, 'Could not open this link');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('About Sopzy')),
      body: ListView(
        padding: const EdgeInsets.all(24),
        children: [
          const SizedBox(height: 18),
          Center(
            child: ClipRRect(
              borderRadius: BorderRadius.circular(24),
              child: Image.asset(
                'assets/logo.png',
                width: 96,
                height: 96,
                fit: BoxFit.cover,
                errorBuilder: (_, _, _) => Container(
                  width: 96,
                  height: 96,
                  color: AppColors.mutedBg,
                  child: const Icon(
                    Icons.restaurant,
                    color: AppColors.coral,
                    size: 44,
                  ),
                ),
              ),
            ),
          ),
          const SizedBox(height: 16),
          const Center(
            child: Text(
              'Sopzy',
              style: TextStyle(
                fontSize: 24,
                fontWeight: FontWeight.w900,
                color: AppColors.navy,
              ),
            ),
          ),
          const SizedBox(height: 4),
          Center(
            child: Text(
              _version.isEmpty ? 'Version' : 'Version $_version',
              style: const TextStyle(fontSize: 13, color: AppColors.subtle),
            ),
          ),
          const SizedBox(height: 20),
          const Center(
            child: Text(
              'Order food from nearby restaurants, cafes and food courts.',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 14,
                height: 1.4,
                color: AppColors.subtle,
              ),
            ),
          ),
          const SizedBox(height: 28),
          _AboutTile(
            icon: Icons.language,
            title: 'Visit website',
            subtitle: 'www.sopzy.in',
            onTap: () => _open(Uri.parse(SopzyLinks.website)),
          ),
          _AboutTile(
            icon: Icons.mail_outline,
            title: 'Contact us',
            subtitle: SopzyLinks.supportEmail,
            onTap: () => _open(Uri.parse('mailto:${SopzyLinks.supportEmail}')),
          ),
          const SizedBox(height: 28),
          const Center(
            child: Text(
              '© 2026 Sopzy. All rights reserved.',
              style: TextStyle(fontSize: 11, color: AppColors.subtle),
            ),
          ),
        ],
      ),
    );
  }
}

class _AboutTile extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;
  const _AboutTile({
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
          leading: Icon(icon, color: AppColors.coral),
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
