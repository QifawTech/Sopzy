import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:image_picker/image_picker.dart';
import '../../core/di/injection.dart';
import '../../core/error/failures.dart';
import '../../core/theme/app_theme.dart';
import '../../data/datasources/api_client.dart';
import '../../domain/entities/entities.dart';
import '../../domain/usecases/usecases.dart';
import '../blocs/auth/auth_bloc.dart';
import 'address_screen.dart';
import 'login_screen.dart';
import 'orders_screen.dart';
import 'scratch_cards_screen.dart';

String _errorMessage(Object e) => e is Failure ? e.message : e.toString().replaceFirst('Exception: ', '');

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  CustomerProfile? _profile;
  String? _error;
  bool _loading = true;
  bool _editing = false;
  bool _saving = false;

  final _nameCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  String? _pickedImageBase64;
  double _walletBalance = 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _phoneCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final p = await sl<GetProfile>().call();
      double wallet = 0;
      try {
        final data = await sl<ApiClient>().get('/customer/wallet');
        wallet = ((data as Map)['balance'] as num?)?.toDouble() ?? 0;
      } catch (_) {
        // Wallet row still shows without balance.
      }
      if (!mounted) return;
      setState(() {
        _profile = p;
        _walletBalance = wallet;
        _loading = false;
        _nameCtrl.text = p.name ?? '';
        _phoneCtrl.text = p.phone ?? '';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = _errorMessage(e);
        _loading = false;
      });
    }
  }

  Future<void> _pickImage() async {
    final picker = ImagePicker();
    final file = await picker.pickImage(source: ImageSource.gallery, maxWidth: 512, imageQuality: 70);
    if (file == null) return;
    final bytes = await file.readAsBytes();
    setState(() {
      _pickedImageBase64 = 'data:image/jpeg;base64,${base64Encode(bytes)}';
    });
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      final p = await sl<UpdateProfile>().call(
        name: _nameCtrl.text.trim().isEmpty ? null : _nameCtrl.text.trim(),
        phone: _phoneCtrl.text.trim().isEmpty ? null : _phoneCtrl.text.trim(),
        profileImage: _pickedImageBase64,
      );
      if (!mounted) return;
      setState(() {
        _profile = p;
        _editing = false;
        _saving = false;
        _pickedImageBase64 = null;
      });
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Profile updated')));
    } catch (e) {
      if (!mounted) return;
      setState(() => _saving = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_errorMessage(e)), backgroundColor: AppColors.danger),
      );
    }
  }

  void _logout() {
    context.read<AuthBloc>().add(AuthLogoutRequested());
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const LoginScreen()),
      (route) => false,
    );
  }

  void _showFullPhoto() {
    final img = _avatarImage();
    if (img == null) return;
    showDialog(
      context: context,
      builder: (_) => Dialog(
        backgroundColor: Colors.black,
        insetPadding: const EdgeInsets.all(24),
        child: InteractiveViewer(
          child: Image(image: img, fit: BoxFit.contain),
        ),
      ),
    );
  }
  Widget _avatarCircle(double size) {
    final img = _avatarImage();
    return ClipOval(
      child: Container(
        width: size,
        height: size,
        color: AppColors.mutedBg,
        child: img == null
            ? Icon(Icons.person, size: size * 0.5, color: AppColors.coral)
            : Image(image: img, fit: BoxFit.fitHeight, alignment: Alignment.center),
      ),
    );
  }
  ImageProvider? _avatarImage() {
    final preview = _pickedImageBase64 ?? _profile?.profileImage;
    if (preview == null || preview.isEmpty) return null;
    try {
      if (preview.startsWith('data:image')) {
        final base64Str = preview.split(',').last;
        return MemoryImage(base64Decode(base64Str));
      }
      return NetworkImage(preview);
    } catch (_) {
      return null;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Profile'),
        actions: [
          if (!_loading && _error == null && _editing)
            TextButton(
              onPressed: () => setState(() {
                _editing = false;
                _pickedImageBase64 = null;
                _nameCtrl.text = _profile?.name ?? '';
                _phoneCtrl.text = _profile?.phone ?? '';
              }),
              child: const Text('Cancel'),
            ),
        ],
      ),
      body: _loading
          // Grey placeholders on first open. Like Swiggy. No spinner flash.
          ? ListView(
              padding: const EdgeInsets.all(20),
              children: [
                Center(
                  child: Container(
                    width: 96,
                    height: 96,
                    decoration: const BoxDecoration(color: AppColors.mutedBg, shape: BoxShape.circle),
                  ),
                ),
                const SizedBox(height: 16),
                Center(
                  child: Container(height: 18, width: 140, decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(6))),
                ),
                const SizedBox(height: 20),
                Container(height: 56, decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(12))),
                const SizedBox(height: 8),
                Container(height: 56, decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(12))),
              ],
            )
          : _error != null
              ? Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(_error!),
                      const SizedBox(height: 12),
                      ElevatedButton(onPressed: _load, child: const Text('Retry')),
                    ],
                  ),
                )
              : ListView(
                  padding: const EdgeInsets.all(20),
                  children: [
                    Center(
                      child: Stack(
                        children: [
                          GestureDetector(
                            onTap: !_editing ? _showFullPhoto : null,
                            child: _avatarCircle(96),
                          ),
                          if (_editing)
                            Positioned(
                              bottom: 0,
                              right: 0,
                              child: InkWell(
                                onTap: _pickImage,
                                child: Container(
                                  padding: const EdgeInsets.all(8),
                                  decoration: const BoxDecoration(color: AppColors.coral, shape: BoxShape.circle),
                                  child: const Icon(Icons.camera_alt, color: Colors.white, size: 16),
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                    if (_editing && (_pickedImageBase64?.isNotEmpty == true || _profile?.profileImage?.isNotEmpty == true))
                      Center(
                        child: TextButton(
                          onPressed: () => setState(() => _pickedImageBase64 = ''),
                          child: const Text('Remove photo'),
                        ),
                      ),
                    const SizedBox(height: 16),
                    if (!_editing) ...[
                      Center(
                        child: Text(
                          _profile?.name?.isNotEmpty == true ? _profile!.name! : _profile?.username ?? '',
                          style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: AppColors.navy),
                        ),
                      ),
                      const SizedBox(height: 4),
                      Center(child: Text(_profile?.email ?? '', style: const TextStyle(color: AppColors.subtle))),
                      const SizedBox(height: 20),
                      _MenuRow(
                        icon: Icons.person_outline,
                        title: 'View / Edit Profile',
                        onTap: () => setState(() => _editing = true),
                      ),
                      _MenuRow(
                        icon: Icons.location_on_outlined,
                        title: 'My Addresses',
                        onTap: () => Navigator.of(context).push(
                          MaterialPageRoute(builder: (_) => const AddressScreen()),
                        ),
                      ),
                      _MenuRow(
                        icon: Icons.card_giftcard_outlined,
                        title: 'My Rewards',
                        subtitle: 'Rs. ${_walletBalance.toStringAsFixed(0)} wallet',
                        onTap: () => Navigator.of(context).push(
                          MaterialPageRoute(builder: (_) => const ScratchCardsScreen()),
                        ),
                      ),
                      _MenuRow(
                        icon: Icons.receipt_long_outlined,
                        title: 'My Orders',
                        onTap: () => Navigator.of(context).push(
                          MaterialPageRoute(builder: (_) => const OrdersScreen()),
                        ),
                      ),
                      _MenuRow(
                        icon: Icons.logout,
                        iconColor: AppColors.danger,
                        title: 'Logout',
                        showArrow: false,
                        onTap: _logout,
                      ),
                    ] else ...[
                      TextFormField(
                        controller: _nameCtrl,
                        decoration: const InputDecoration(labelText: 'Name', prefixIcon: Icon(Icons.person_outline)),
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _phoneCtrl,
                        keyboardType: TextInputType.phone,
                        decoration: const InputDecoration(labelText: 'Phone', prefixIcon: Icon(Icons.phone_outlined)),
                      ),
                      const SizedBox(height: 20),
                      ElevatedButton(
                        onPressed: _saving ? null : _save,
                        child: Text(_saving ? 'Saving...' : 'Save'),
                      ),
                    ],
                  ],
                ),
    );
  }
}

class _MenuRow extends StatelessWidget {
  final IconData icon;
  final Color iconColor;
  final String title;
  final String? subtitle;
  final bool showArrow;
  final VoidCallback onTap;
  const _MenuRow({
    required this.icon,
    this.iconColor = AppColors.coral,
    required this.title,
    this.subtitle,
    this.showArrow = true,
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
      child: ListTile(
        contentPadding:
            const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
        leading: Icon(icon, color: iconColor, size: 28),
        title: Text(title,
            style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w500,
                color: AppColors.navy)),
        subtitle: subtitle == null
            ? null
            : Text(subtitle!,
                style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                    color: AppColors.navy)),
        trailing: showArrow
            ? const Icon(Icons.chevron_right,
                color: AppColors.navy, size: 26)
            : null,
        onTap: onTap,
      ),
    );
  }
}
