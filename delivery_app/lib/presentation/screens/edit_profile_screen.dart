import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../../core/theme/app_theme.dart';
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
  String? _pickedImageBase64;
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

  ImageProvider? _previewImage() {
    final preview = _pickedImageBase64 ?? widget.profile.profileImage;
    if (preview == null || preview.isEmpty) return null;
    try {
      if (preview.startsWith('data:image')) {
        return MemoryImage(base64Decode(preview.split(',').last));
      }
      return NetworkImage(preview);
    } catch (_) {
      return null;
    }
  }

  Future<void> _pickImage() async {
    final file = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 512, imageQuality: 70);
    if (file == null) return;
    final bytes = await file.readAsBytes();
    setState(() {
      _pickedImageBase64 = 'data:image/jpeg;base64,${base64Encode(bytes)}';
    });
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
        profileImage: _pickedImageBase64,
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

  @override
  Widget build(BuildContext context) {
    final img = _previewImage();
    return Scaffold(
      appBar: AppBar(title: const Text('Edit Profile')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Center(
            child: Stack(
              children: [
                ClipOval(
                  child: Container(
                    width: 96,
                    height: 96,
                    color: AppColors.mutedBg,
                    child: img == null
                        ? const Icon(Icons.person, size: 48, color: AppColors.coral)
                        : Image(image: img, fit: BoxFit.fitHeight, alignment: Alignment.center),
                  ),
                ),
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
          if (_pickedImageBase64?.isNotEmpty == true)
            Center(
              child: TextButton(
                onPressed: () => setState(() => _pickedImageBase64 = ''),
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
