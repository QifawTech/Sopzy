import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:image_picker/image_picker.dart';
import '../../core/theme/app_theme.dart';
import '../blocs/auth_bloc.dart';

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
  String? _vehicleType;
  final _vehicleNameCtrl = TextEditingController();
  final _aadharCtrl = TextEditingController();
  final _dlCtrl = TextEditingController();
  String? _profileImageBase64;
  String? _aadharImage;
  String? _dlImage;
  bool _obscure = true;
  bool _loading = false;
  final _picker = ImagePicker();

  Future<void> _pickProfileImage() async {
    final XFile? image = await _picker.pickImage(
      source: ImageSource.gallery,
      maxWidth: 400,
      maxHeight: 400,
      imageQuality: 70,
    );
    if (image != null) {
      final bytes = await image.readAsBytes();
      setState(() => _profileImageBase64 = 'data:image/jpeg;base64,${base64Encode(bytes)}');
    }
  }

  Future<String?> _pickDocumentImage() async {
    final XFile? image = await _picker.pickImage(
      source: ImageSource.gallery,
      maxWidth: 800,
      maxHeight: 800,
      imageQuality: 80,
    );
    if (image != null) {
      final bytes = await image.readAsBytes();
      return 'data:image/jpeg;base64,${base64Encode(bytes)}';
    }
    return null;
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
      profileImage: _profileImageBase64,
      vehicleType: _vehicleType,
      vehicleName: _vehicleNameCtrl.text.trim().isEmpty ? null : _vehicleNameCtrl.text.trim(),
      aadharNumber: _aadharCtrl.text.trim().isEmpty ? null : _aadharCtrl.text.trim(),
      aadharImage: _aadharImage,
      drivingLicenseNumber: _dlCtrl.text.trim().isEmpty ? null : _dlCtrl.text.trim(),
      drivingLicenseImage: _dlImage,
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
    _vehicleNameCtrl.dispose();
    _aadharCtrl.dispose();
    _dlCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<AuthBloc, AuthState>(
      listener: (context, state) {
        if (state is AuthError) {
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(state.message), backgroundColor: AppColors.danger));
          setState(() => _loading = false);
        }
        if (state is AuthPendingApproval) {
          Navigator.of(context).pop();
        }
      },
      builder: (context, state) {
        return Scaffold(
          appBar: AppBar(title: const Text('Become a Delivery Partner')),
          body: SafeArea(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(20),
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
                              radius: 50,
                              backgroundColor: AppColors.mutedBg,
                              backgroundImage: _profileImageBase64 != null
                                  ? MemoryImage(base64Decode(_profileImageBase64!.split(',').last))
                                  : null,
                              child: _profileImageBase64 == null
                                  ? const Icon(Icons.person_outline, size: 40, color: AppColors.subtle)
                                  : null,
                            ),
                            Positioned(
                              bottom: 0,
                              right: 0,
                              child: Container(
                                padding: const EdgeInsets.all(6),
                                decoration: const BoxDecoration(color: AppColors.coral, shape: BoxShape.circle),
                                child: const Icon(Icons.camera_alt, size: 16, color: Colors.white),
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
                    const Text('Personal Details', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.navy)),
                    const SizedBox(height: 12),
                    TextFormField(controller: _nameCtrl, decoration: const InputDecoration(labelText: 'Full Name *', prefixIcon: Icon(Icons.person_outline)),
                      validator: (v) => v == null || v.trim().length < 2 ? 'Required' : null),
                    const SizedBox(height: 12),
                    TextFormField(controller: _emailCtrl, keyboardType: TextInputType.emailAddress, decoration: const InputDecoration(labelText: 'Email *', prefixIcon: Icon(Icons.email_outlined)),
                      validator: (v) => (v == null || !v.contains('@')) ? 'Valid email required' : null),
                    const SizedBox(height: 12),
                    TextFormField(controller: _phoneCtrl, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'Phone Number *', prefixIcon: Icon(Icons.phone_outlined)),
                      validator: (v) => (v == null || v.trim().length < 10) ? 'Valid phone required' : null),
                    const SizedBox(height: 12),
                    TextFormField(controller: _usernameCtrl, decoration: const InputDecoration(labelText: 'Username *', prefixIcon: Icon(Icons.alternate_email)),
                      validator: (v) => (v == null || v.trim().length < 3) ? 'At least 3 characters' : null),
                    const SizedBox(height: 12),
                    TextFormField(controller: _passwordCtrl, obscureText: _obscure, decoration: InputDecoration(
                        labelText: 'Password *', prefixIcon: const Icon(Icons.lock_outline),
                        suffixIcon: IconButton(
                          icon: Icon(_obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                          onPressed: () => setState(() => _obscure = !_obscure),
                        )),
                      validator: (v) => (v == null || v.length < 6) ? 'At least 6 characters' : null),
                    const SizedBox(height: 24),
                    const Text('Vehicle Details', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.navy)),
                    const SizedBox(height: 12),
                    const Text('Do you have a bike or scooty?', style: TextStyle(color: AppColors.subtle, fontSize: 14)),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(child: _VehicleChip(label: 'Bike', icon: Icons.two_wheeler, selected: _vehicleType == 'bike', onTap: () => setState(() => _vehicleType = 'bike'))),
                        const SizedBox(width: 12),
                        Expanded(child: _VehicleChip(label: 'Scooty', icon: Icons.electric_scooter, selected: _vehicleType == 'scooty', onTap: () => setState(() => _vehicleType = 'scooty'))),
                      ],
                    ),
                    const SizedBox(height: 12),
                    TextFormField(controller: _vehicleNameCtrl, decoration: const InputDecoration(labelText: 'Vehicle Name (e.g., Honda Activa)', prefixIcon: Icon(Icons.directions_car))),
                    const SizedBox(height: 24),
                    const Text('Documents', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.navy)),
                    const SizedBox(height: 12),
                    TextFormField(controller: _aadharCtrl, decoration: const InputDecoration(labelText: 'Aadhar Number', prefixIcon: Icon(Icons.badge_outlined))),
                    const SizedBox(height: 8),
                    OutlinedButton.icon(
                      onPressed: () async { final img = await _pickDocumentImage(); if (img != null) setState(() => _aadharImage = img); },
                      icon: Icon(_aadharImage != null ? Icons.check : Icons.upload),
                      label: Text(_aadharImage != null ? 'Aadhar Image Added' : 'Upload Aadhar Card Image'),
                      style: OutlinedButton.styleFrom(foregroundColor: _aadharImage != null ? AppColors.success : AppColors.navy),
                    ),
                    const SizedBox(height: 12),
                    TextFormField(controller: _dlCtrl, decoration: const InputDecoration(labelText: 'Driving License Number', prefixIcon: Icon(Icons.credit_card))),
                    const SizedBox(height: 8),
                    OutlinedButton.icon(
                      onPressed: () async { final img = await _pickDocumentImage(); if (img != null) setState(() => _dlImage = img); },
                      icon: Icon(_dlImage != null ? Icons.check : Icons.upload),
                      label: Text(_dlImage != null ? 'License Image Added' : 'Upload Driving License Image'),
                      style: OutlinedButton.styleFrom(foregroundColor: _dlImage != null ? AppColors.success : AppColors.navy),
                    ),
                    const SizedBox(height: 32),
                    ElevatedButton(
                      onPressed: _loading ? null : _submit,
                      child: _loading
                          ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                          : const Text('Submit Application'),
                    ),
                  ],
                ),
              ),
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
      borderRadius: BorderRadius.circular(10),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 14),
        decoration: BoxDecoration(
          color: selected ? AppColors.coral.withValues(alpha: 0.1) : AppColors.mutedBg,
          borderRadius: BorderRadius.circular(10),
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
