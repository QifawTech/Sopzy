import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/image_upload.dart';
import '../../data/datasources/datasource.dart';
import '../../data/models/models.dart';
import '../../injection.dart';

/// Rider edits own photo, name, phone, vehicle. Like customer profile.
class EditProfileScreen extends StatefulWidget {
  final DeliveryPartnerModel profile;
  const EditProfileScreen({super.key, required this.profile});

  @override
  State<EditProfileScreen> createState() => _EditProfileScreenState();
}

class _EditProfileScreenState extends State<EditProfileScreen> {
  late final TextEditingController _nameCtrl;
  late final TextEditingController _phoneCtrl;
  late final TextEditingController _vehicleCtrl;
  String? _vehicleType;
  String? _profileImageUrl;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _nameCtrl = TextEditingController(text: widget.profile.name);
    _phoneCtrl = TextEditingController(text: widget.profile.phone);
    _vehicleCtrl = TextEditingController(text: widget.profile.vehicleName ?? '');
    _vehicleType = widget.profile.vehicleType;
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _phoneCtrl.dispose();
    _vehicleCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickImage() async {
    final file = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 512, imageQuality: 70);
    if (file == null) return;
    final bytes = await file.readAsBytes();
    setState(() => _saving = true);
    try {
      final url = await ImageUploader.uploadImage(bytes, file.name);
      if (url != null) {
        setState(() => _profileImageUrl = url);
      }
    } catch (_) {}
    if (mounted) setState(() => _saving = false);
  }

  Future<void> _save() async {
    if (_nameCtrl.text.trim().length < 2) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Enter your name')));
      return;
    }
    setState(() => _saving = true);
    try {
      await sl<DeliveryAuthDataSource>().updateMyProfile(
        name: _nameCtrl.text.trim(),
        phone: _phoneCtrl.text.trim().isEmpty ? null : _phoneCtrl.text.trim(),
        vehicleType: _vehicleType,
        vehicleName: _vehicleCtrl.text.trim().isEmpty ? null : _vehicleCtrl.text.trim(),
        profileImage: _profileImageUrl,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Profile updated')));
      Navigator.of(context).pop(true);
    } catch (e) {
      if (!mounted) return;
      setState(() => _saving = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', '')), backgroundColor: AppColors.danger),
      );
    }
  }

  Widget _buildAvatar() {
    final url = _profileImageUrl ?? widget.profile.profileImage;
    return ClipOval(
      child: Container(
        width: 96,
        height: 96,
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

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Edit Profile')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Center(
            child: Stack(
              children: [
                _buildAvatar(),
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
          if (_profileImageUrl?.isNotEmpty == true)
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
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            initialValue: _vehicleType,
            decoration: const InputDecoration(labelText: 'Vehicle type', prefixIcon: Icon(Icons.two_wheeler_outlined)),
            items: const [
              DropdownMenuItem(value: 'bike', child: Text('Bike')),
              DropdownMenuItem(value: 'scooty', child: Text('Scooty')),
            ],
            onChanged: (v) => setState(() => _vehicleType = v),
          ),
          const SizedBox(height: 12),
          TextFormField(
            controller: _vehicleCtrl,
            decoration: const InputDecoration(labelText: 'Vehicle name (optional)', prefixIcon: Icon(Icons.directions_bike_outlined)),
          ),
          const SizedBox(height: 20),
          ElevatedButton(
            onPressed: _saving ? null : _save,
            child: Text(_saving ? 'Saving...' : 'Save'),
          ),
        ],
      ),
    );
  }
}