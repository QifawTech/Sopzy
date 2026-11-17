import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:image_picker/image_picker.dart';
import '../../core/theme/app_theme.dart';
import '../blocs/auth_bloc.dart';
import '../widgets/auth_widgets.dart';
import '../../core/utils/image_upload.dart';

class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key});

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final _formKey = GlobalKey<FormState>();
  final _nameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _usernameCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _referralCtrl = TextEditingController();
  String? _vehicleType;
  final _vehicleNameCtrl = TextEditingController();
  final _aadharCtrl = TextEditingController();
  final _dlCtrl = TextEditingController();
  String? _profileImageUrl;
  String? _aadharImage;
  String? _dlImage;
  bool _loading = false;
  final _picker = ImagePicker();

  Future<void> _pickProfileImage() async {
    final XFile? image = await _picker.pickImage(
      source: ImageSource.gallery,
      maxWidth: 400,
      maxHeight: 400,
      imageQuality: 70,
    );
    if (image == null) return;
    setState(() => _loading = true);
    try {
      final bytes = await image.readAsBytes();
      final url = await ImageUploader.uploadImage(bytes, image.name);
      if (url != null) {
        setState(() => _profileImageUrl = url);
      }
    } catch (_) {}
    if (mounted) setState(() => _loading = false);
  }

  Future<String?> _pickDocumentImage() async {
    final XFile? image = await _picker.pickImage(
      source: ImageSource.gallery,
      maxWidth: 800,
      maxHeight: 800,
      imageQuality: 80,
    );
    if (image == null) return null;
    setState(() => _loading = true);
    try {
      final bytes = await image.readAsBytes();
      final url = await ImageUploader.uploadImage(bytes, image.name);
      if (mounted) setState(() => _loading = false);
      return url;
    } catch (_) {
      if (mounted) setState(() => _loading = false);
      return null;
    }
  }

  void _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _loading = true);

    _aadharImage ??= await _pickDocumentImage();
    _dlImage ??= await _pickDocumentImage();

    if (!mounted) return;
    context.read<AuthBloc>().add(AuthRegisterRequested(
      name: _nameCtrl.text.trim(),
      email: _emailCtrl.text.trim(),
      phone: _phoneCtrl.text.trim(),
      username: _usernameCtrl.text.trim(),
      password: _passwordCtrl.text,
      profileImage: _profileImageUrl,
      vehicleType: _vehicleType,
      vehicleName: _vehicleNameCtrl.text.trim().isEmpty ? null : _vehicleNameCtrl.text.trim(),
      aadharNumber: _aadharCtrl.text.trim().isEmpty ? null : _aadharCtrl.text.trim(),
      aadharImage: _aadharImage,
      drivingLicenseNumber: _dlCtrl.text.trim().isEmpty ? null : _dlCtrl.text.trim(),
      drivingLicenseImage: _dlImage,
      referralCode: _referralCtrl.text.trim().isEmpty ? null : _referralCtrl.text.trim(),
    ));

    if (mounted) setState(() => _loading = false);
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _emailCtrl.dispose();
    _phoneCtrl.dispose();
    _usernameCtrl.dispose();
    _passwordCtrl.dispose();
    _referralCtrl.dispose();
    _vehicleNameCtrl.dispose();
    _aadharCtrl.dispose();
    _dlCtrl.dispose();
    super.dispose();
  }

  Widget _section(String title) {
    return Padding(
      padding: const EdgeInsets.only(top: 4, bottom: 10),
      child: Text(
        title,
        style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: AppColors.navy),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<AuthBloc, AuthState>(
      listener: (context, state) {
        if (state is AuthError) {
          setState(() => _loading = false);
        }
        if (state is AuthPendingApproval) {
          Navigator.of(context).pop();
        }
      },
      builder: (context, state) {
        final error = state is AuthError ? state.message : null;
        return AuthShell(
          brand: 'Sopzy Rider',
          role: 'RIDER',
          icon: Icons.delivery_dining,
          headline: 'Join the\nSopzy fleet.',
          tagline: 'Complete your profile and start earning with Sopzy.',
          title: 'Become a partner',
          subtitle: 'Tell us about you and your vehicle.',
          onBack: () => Navigator.of(context).maybePop(),
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Center(
                  child: GestureDetector(
                    onTap: _pickProfileImage,
                    child: Stack(
                      children: [
                        CircleAvatar(
                          radius: 46,
                          backgroundColor: AppColors.mutedBg,
                          backgroundImage: _profileImageUrl != null
                              ? NetworkImage(_profileImageUrl!)
                              : null,
                          child: _profileImageUrl == null
                              ? const Icon(Icons.person_outline, size: 38, color: AppColors.subtle)
                              : null,
                        ),
                        Positioned(
                          bottom: 0,
                          right: 0,
                          child: Container(
                            padding: const EdgeInsets.all(6),
                            decoration: const BoxDecoration(color: AppColors.coral, shape: BoxShape.circle),
                            child: const Icon(Icons.camera_alt, size: 15, color: Colors.white),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                const Center(
                  child: Text('Tap to add profile photo', style: TextStyle(color: AppColors.subtle, fontSize: 12)),
                ),
                const SizedBox(height: 20),
                _section('Personal Details'),
                AuthField(
                  controller: _nameCtrl,
                  label: 'Full Name *',
                  hint: 'Your full name',
                  icon: Icons.person_outline,
                  capitalization: TextCapitalization.words,
                  validator: (v) => v == null || v.trim().length < 2 ? 'Required' : null,
                ),
                AuthField(
                  controller: _emailCtrl,
                  label: 'Email *',
                  hint: 'you@example.com',
                  icon: Icons.email_outlined,
                  keyboardType: TextInputType.emailAddress,
                  validator: (v) => (v == null || !v.contains('@')) ? 'Valid email required' : null,
                ),
                AuthField(
                  controller: _phoneCtrl,
                  label: 'Phone Number *',
                  hint: '10-digit mobile number',
                  icon: Icons.phone_outlined,
                  keyboardType: TextInputType.phone,
                  validator: (v) => (v == null || v.trim().length < 10) ? 'Valid phone required' : null,
                ),
                AuthField(
                  controller: _usernameCtrl,
                  label: 'Username *',
                  hint: 'Choose a username',
                  icon: Icons.alternate_email,
                  validator: (v) => (v == null || v.trim().length < 3) ? 'At least 3 characters' : null,
                ),
                AuthField(
                  controller: _passwordCtrl,
                  label: 'Password *',
                  hint: 'At least 6 characters',
                  icon: Icons.lock_outline,
                  password: true,
                  validator: (v) => (v == null || v.length < 6) ? 'At least 6 characters' : null,
                ),
                AuthField(
                  controller: _referralCtrl,
                  label: 'Referral Code (optional)',
                  hint: 'Code from the rider who invited you',
                  icon: Icons.card_giftcard_outlined,
                  capitalization: TextCapitalization.characters,
                ),
                _section('Vehicle Details'),
                const Text('Do you have a bike or scooty?', style: TextStyle(color: AppColors.subtle, fontSize: 13.5)),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(child: _VehicleChip(label: 'Bike', icon: Icons.two_wheeler, selected: _vehicleType == 'bike', onTap: () => setState(() => _vehicleType = 'bike'))),
                    const SizedBox(width: 12),
                    Expanded(child: _VehicleChip(label: 'Scooty', icon: Icons.electric_scooter, selected: _vehicleType == 'scooty', onTap: () => setState(() => _vehicleType = 'scooty'))),
                  ],
                ),
                const SizedBox(height: 16),
                AuthField(
                  controller: _vehicleNameCtrl,
                  label: 'Vehicle Name',
                  hint: 'e.g., Honda Activa',
                  icon: Icons.directions_car,
                  capitalization: TextCapitalization.words,
                ),
                _section('Documents'),
                AuthField(
                  controller: _aadharCtrl,
                  label: 'Aadhar Number',
                  hint: 'Your Aadhar number',
                  icon: Icons.badge_outlined,
                ),
                OutlinedButton.icon(
                  onPressed: () async {
                    final img = await _pickDocumentImage();
                    if (img != null) setState(() => _aadharImage = img);
                  },
                  icon: Icon(_aadharImage != null ? Icons.check : Icons.upload, size: 18),
                  label: Text(_aadharImage != null ? 'Aadhar Image Added' : 'Upload Aadhar Card Image'),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: _aadharImage != null ? AppColors.success : AppColors.navy,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    side: const BorderSide(color: AppColors.cardBorder),
                  ),
                ),
                const SizedBox(height: 16),
                AuthField(
                  controller: _dlCtrl,
                  label: 'Driving License Number',
                  hint: 'Your driving license number',
                  icon: Icons.credit_card,
                ),
                OutlinedButton.icon(
                  onPressed: () async {
                    final img = await _pickDocumentImage();
                    if (img != null) setState(() => _dlImage = img);
                  },
                  icon: Icon(_dlImage != null ? Icons.check : Icons.upload, size: 18),
                  label: Text(_dlImage != null ? 'License Image Added' : 'Upload Driving License Image'),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: _dlImage != null ? AppColors.success : AppColors.navy,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    side: const BorderSide(color: AppColors.cardBorder),
                  ),
                ),
                const SizedBox(height: 24),
                if (error != null) AuthErrorBanner(error),
                AuthButton(
                  label: 'Submit Application',
                  loading: _loading,
                  onPressed: _submit,
                ),
                const SizedBox(height: 10),
                AuthSwitch(
                  prompt: 'Already have an account?',
                  action: 'Sign in',
                  onTap: () => Navigator.of(context).maybePop(),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _VehicleChip extends StatelessWidget {
  final String label;
  final IconData icon;
  final bool selected;
  final VoidCallback onTap;
  const _VehicleChip({required this.label, required this.icon, required this.selected, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 14),
        decoration: BoxDecoration(
          color: selected ? AppColors.coral.withValues(alpha: 0.1) : AppColors.mutedBg,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: selected ? AppColors.coral : AppColors.cardBorder),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, color: selected ? AppColors.coral : AppColors.subtle, size: 20),
            const SizedBox(width: 8),
            Text(label, style: TextStyle(color: selected ? AppColors.coral : AppColors.navy, fontWeight: FontWeight.w600)),
          ],
        ),
      ),
    );
  }
}
