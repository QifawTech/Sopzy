import '../../core/widgets/toast.dart';

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:image_picker/image_picker.dart';
import '../../core/config/legal_documents.dart';
import '../../core/di/injection.dart';
import '../../core/error/failures.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/image_upload.dart';
import '../../data/datasources/api_client.dart';
import '../../domain/entities/entities.dart';
import '../../domain/usecases/usecases.dart';
import '../blocs/auth/auth_bloc.dart';
import 'about_screen.dart';
import 'address_screen.dart';
import 'help_support_screen.dart';
import 'legal_screen.dart';
import 'login_screen.dart';
import 'my_ratings_screen.dart';
import 'orders_screen.dart';
import 'scratch_cards_screen.dart';
import 'top_orders_screen.dart';
import 'wallet_screen.dart';
import 'wishlist_screen.dart';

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
  String? _profileImageUrl;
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
    final url = await ImageUploader.uploadImage(bytes, file.name);
    if (url != null && mounted) {
      setState(() => _profileImageUrl = url);
    }
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      final p = await sl<UpdateProfile>().call(
        name: _nameCtrl.text.trim().isEmpty ? null : _nameCtrl.text.trim(),
        phone: _phoneCtrl.text.trim().isEmpty ? null : _phoneCtrl.text.trim(),
        profileImage: _profileImageUrl,
      );
      if (!mounted) return;
      setState(() {
        _profile = p;
        _editing = false;
        _saving = false;
        _profileImageUrl = null;
      });
      showAppToast(context, 'Profile updated');
    } catch (e) {
      if (!mounted) return;
      setState(() => _saving = false);
      showAppToast(context, _errorMessage(e));
    }
  }

  void _logout() {
    context.read<AuthBloc>().add(AuthLogoutRequested());
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const LoginScreen()),
          (route) => false,
    );
  }

  Future<void> _openWallet() async {
    await Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => const WalletScreen()),
    );
    if (mounted) _load();
  }

  void _go(Widget screen) {
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));
  }

  void _showFullPhoto() {
    final url = _profileImageUrl ?? _profile?.profileImage;
    if (url == null || url.isEmpty) return;
    showDialog(
      context: context,
      builder: (_) => Dialog(
        backgroundColor: Colors.black,
        insetPadding: const EdgeInsets.all(24),
        child: InteractiveViewer(
          child: Image.network(
            url,
            fit: BoxFit.contain,
            errorBuilder: (_, __, ___) => const Icon(Icons.person, size: 48, color: AppColors.coral),
          ),
        ),
      ),
    );
  }

  Widget _avatarCircle(double size) {
    final url = _profileImageUrl ?? _profile?.profileImage;
    return ClipOval(
      child: Container(
        width: size,
        height: size,
        color: AppColors.mutedBg,
        child: url == null
            ? const Icon(Icons.person, size: 48, color: AppColors.coral)
            : Image.network(
                url,
                fit: BoxFit.cover,
                errorBuilder: (_, __, ___) => const Icon(Icons.person, size: 48, color: AppColors.coral),
              ),
      ),
    );
  }

  Widget _headerCard() {
    final name = _profile?.name?.isNotEmpty == true ? _profile!.name! : _profile?.username ?? '';
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Row(
        children: [
          GestureDetector(onTap: _showFullPhoto, child: _avatarCircle(64)),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AppColors.navy),
                ),
                const SizedBox(height: 2),
                Text(
                  _profile?.email ?? '',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 13, color: AppColors.subtle),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          InkWell(
            onTap: () => setState(() => _editing = true),
            borderRadius: BorderRadius.circular(20),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: AppColors.cardBorder),
              ),
              child: const Text(
                'Edit',
                style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.coral),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _listCard() {
    final rows = <_ListRow>[
      _ListRow(
        icon: Icons.location_on_outlined,
        title: 'My Addresses',
        onTap: () => _go(const AddressScreen()),
      ),
      _ListRow(
        icon: Icons.account_balance_wallet_outlined,
        title: 'My Wallet',
        subtitle: 'Rs. ${_walletBalance.toStringAsFixed(0)} balance',
        onTap: _openWallet,
      ),
      _ListRow(
        icon: Icons.card_giftcard_outlined,
        title: 'My Rewards',
        subtitle: 'Scratch cards & coupons',
        onTap: () => _go(const ScratchCardsScreen()),
      ),
      _ListRow(
        icon: Icons.favorite_border,
        title: 'Wishlist',
        subtitle: 'Saved dishes & restaurants',
        onTap: () => _go(const WishlistScreen()),
      ),
      _ListRow(
        icon: Icons.receipt_long_outlined,
        title: 'My Orders',
        onTap: () => _go(const OrdersScreen()),
      ),
      _ListRow(
        icon: Icons.local_fire_department_outlined,
        title: 'My Top Orders',
        subtitle: 'Your most ordered dishes',
        onTap: () => _go(const TopOrdersScreen()),
      ),
      _ListRow(
        icon: Icons.star_border,
        title: 'My Ratings & Reviews',
        subtitle: 'Food and delivery ratings',
        onTap: () => _go(const MyRatingsScreen()),
      ),
      _ListRow(
        icon: Icons.help_outline,
        title: 'Help & Support',
        onTap: () => _go(const HelpSupportScreen()),
      ),
      _ListRow(
        icon: Icons.description_outlined,
        title: 'Terms of Use',
        onTap: () => _go(const LegalScreen(document: SopzyLegal.terms)),
      ),
      _ListRow(
        icon: Icons.privacy_tip_outlined,
        title: 'Privacy Policy',
        onTap: () => _go(const LegalScreen(document: SopzyLegal.privacy)),
      ),
      _ListRow(
        icon: Icons.currency_exchange_outlined,
        title: 'Refund Policy',
        onTap: () => _go(const LegalScreen(document: SopzyLegal.refund)),
      ),
      _ListRow(
        icon: Icons.info_outline,
        title: 'About Sopzy',
        onTap: () => _go(const AboutScreen()),
      ),
      _ListRow(
        icon: Icons.logout,
        iconColor: AppColors.danger,
        titleColor: AppColors.danger,
        title: 'Logout',
        showArrow: false,
        onTap: _logout,
      ),
    ];

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Column(
        children: [
          for (int i = 0; i < rows.length; i++) ...[
            rows[i],
            if (i != rows.length - 1) const Divider(height: 1, thickness: 1, color: AppColors.cardBorder),
          ],
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('My Account'),
        actions: [
          if (!_loading && _error == null && _editing)
            TextButton(
              onPressed: () => setState(() {
                _editing = false;
                _profileImageUrl = null;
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
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 160),
        children: [
          Container(height: 96, decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(24))),
          const SizedBox(height: 16),
          Container(height: 56, decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(24))),
          const SizedBox(height: 8),
          Container(height: 56, decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(24))),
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
          : _editing
          ? ListView(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 160),
        children: [
          Center(
            child: Stack(
              children: [
                _avatarCircle(96),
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
          if (_profileImageUrl?.isNotEmpty == true || _profile?.profileImage?.isNotEmpty == true)
            Center(
              child: TextButton(
                onPressed: () => setState(() => _profileImageUrl = null),
                child: const Text('Remove photo'),
              ),
            ),
          const SizedBox(height: 16),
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
      )
          : ListView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 160),
        children: [
          _headerCard(),
          const SizedBox(height: 14),
          _listCard(),
        ],
      ),
    );
  }
}

/// Row inside the big rounded list card, separated by dividers.
class _ListRow extends StatelessWidget {
  final IconData icon;
  final Color iconColor;
  final Color titleColor;
  final String title;
  final String? subtitle;
  final bool showArrow;
  final VoidCallback onTap;
  const _ListRow({
    required this.icon,
    this.iconColor = AppColors.navy,
    this.titleColor = AppColors.navy,
    required this.title,
    this.subtitle,
    this.showArrow = true,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 18),
        child: Row(
          children: [
            Icon(icon, color: iconColor, size: 26),
            const SizedBox(width: 16),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.w500, color: titleColor),
                  ),
                  if (subtitle != null) ...[
                    const SizedBox(height: 2),
                    Text(
                      subtitle!,
                      style: const TextStyle(fontSize: 12, color: AppColors.subtle),
                    ),
                  ],
                ],
              ),
            ),
            if (showArrow) const Icon(Icons.chevron_right, color: AppColors.subtle, size: 24),
          ],
        ),
      ),
    );
  }
}