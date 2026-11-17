import 'package:flutter/material.dart';
import '../../core/widgets/toast.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../domain/usecases/usecases.dart';

const _kBorder = Color(0xFFD9DCE1);

class AddressArea {
  final LatLng point;
  final String label;
  final String subtitle;
  const AddressArea({
    required this.point,
    required this.label,
    required this.subtitle,
  });
}

class AddressDetailsScreen extends StatefulWidget {
  final AddressArea area;
  final Future<AddressArea?> Function(LatLng current) onPickArea;
  const AddressDetailsScreen({
    super.key,
    required this.area,
    required this.onPickArea,
  });

  @override
  State<AddressDetailsScreen> createState() => _AddressDetailsScreenState();
}

class _AddressDetailsScreenState extends State<AddressDetailsScreen> {
  late AddressArea _area = widget.area;
  final _nameCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _buildingCtrl = TextEditingController();
  final _streetCtrl = TextEditingController();
  final _saveAsCtrl = TextEditingController();
  final _areaCtrl = TextEditingController();
  String _kind = 'home';
  bool _useAccount = false;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _areaCtrl.text =
        widget.area.subtitle.isNotEmpty ? widget.area.subtitle : widget.area.label;
    _loadProfile();
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _phoneCtrl.dispose();
    _buildingCtrl.dispose();
    _streetCtrl.dispose();
    _saveAsCtrl.dispose();
    _areaCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadProfile() async {
    try {
      final profile = await sl<GetProfile>().call();
      if (!mounted) return;
      if (_useAccount) {
        _nameCtrl.text = profile.name ?? '';
        _phoneCtrl.text = profile.phone ?? '';
      }
    } catch (_) {}
  }

  void _toast(String msg) {
    if (!mounted) return;
    showAppToast(context, msg);
  }

  void _toggleAccount(bool v) {
    setState(() => _useAccount = v);
    if (v) {
      _loadProfile();
    }
  }

  Future<void> _changeArea() async {
    final picked = await widget.onPickArea(_area.point);
    if (picked == null || !mounted) return;
    setState(() {
      _area = picked;
      _areaCtrl.text =
          picked.subtitle.isNotEmpty ? picked.subtitle : picked.label;
    });
  }

  Future<void> _save() async {
    if (_saving) return;
    final name = _nameCtrl.text.trim();
    final phone = _phoneCtrl.text.trim();
    final building = _buildingCtrl.text.trim();
    final street = _streetCtrl.text.trim();
    final saveAs = _saveAsCtrl.text.trim();
    final areaText = _area.subtitle.isNotEmpty ? _area.subtitle : _area.label;

    if (name.isEmpty) return _toast('Enter receiver name');
    if (phone.replaceAll(RegExp(r'\D'), '').length < 10) {
      return _toast("Enter receiver's number");
    }
    if (building.isEmpty) return _toast('Enter building / floor');
    if (areaText.isEmpty) return _toast('Pick the area on the map');
    if (saveAs.isEmpty) return _toast('Enter save address as');

    final address = [
      if (street.isNotEmpty) street,
      if (areaText.isNotEmpty) areaText,
    ].join(', ');

    setState(() => _saving = true);
    try {
      final saved = await sl<SaveAddress>().call(
        label: saveAs,
        receiverName: name,
        flat: building,
        address: address,
        phone: phone,
        lat: _area.point.latitude,
        lng: _area.point.longitude,
      );
      if (mounted) Navigator.of(context).pop(saved);
    } catch (_) {
      if (mounted) setState(() => _saving = false);
      _toast('Could not save address');
    }
  }

  Widget _sectionTitle(String text) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(0, 20, 0, 10),
      child: Text(
        text,
        style: const TextStyle(
          fontSize: 16,
          fontWeight: FontWeight.w800,
          color: AppColors.navy,
        ),
      ),
    );
  }

  InputDecoration _dec(String hint) => InputDecoration(
    hintText: hint,
    hintStyle: const TextStyle(fontSize: 14, color: AppColors.subtle),
    filled: false,
    isDense: true,
    contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 16),
    border: OutlineInputBorder(
      borderRadius: BorderRadius.circular(12),
      borderSide: const BorderSide(color: _kBorder),
    ),
    enabledBorder: OutlineInputBorder(
      borderRadius: BorderRadius.circular(12),
      borderSide: const BorderSide(color: _kBorder),
    ),
    focusedBorder: OutlineInputBorder(
      borderRadius: BorderRadius.circular(12),
      borderSide: const BorderSide(color: AppColors.coral, width: 1.4),
    ),
  );

  Widget _kindOption(String value, IconData icon, String label) {
    final selected = _kind == value;
    return Expanded(
      child: GestureDetector(
        onTap: () => setState(() => _kind = value),
        child: Container(
          height: 46,
          decoration: BoxDecoration(
            color: selected ? AppColors.navy : Colors.transparent,
            borderRadius: BorderRadius.circular(24),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(
                icon,
                size: 18,
                color: selected ? Colors.white : AppColors.navy,
              ),
              const SizedBox(width: 6),
              Text(
                label,
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: selected ? Colors.white : AppColors.navy,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _miniMap() {
    return GestureDetector(
      onTap: _changeArea,
      child: Container(
        width: 86,
        height: 86,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: _kBorder),
        ),
        clipBehavior: Clip.antiAlias,
        child: Stack(
          fit: StackFit.expand,
          children: [
            FlutterMap(
              options: MapOptions(
                initialCenter: _area.point,
                initialZoom: 15,
                interactionOptions: const InteractionOptions(
                  flags: InteractiveFlag.none,
                ),
              ),
              children: [
                TileLayer(
                  urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                  userAgentPackageName: 'in.sopzy.customer',
                ),
              ],
            ),
            const Center(
              child: Icon(
                Icons.location_on,
                color: AppColors.coral,
                size: 26,
              ),
            ),
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: Container(
                padding: const EdgeInsets.symmetric(vertical: 3),
                color: Colors.white.withValues(alpha: 0.86),
                child: const Text(
                  'Change',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w800,
                    color: AppColors.coral,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final title = _area.subtitle.isNotEmpty
        ? '${_area.label} | ${_area.subtitle}'
        : _area.label;
    return Scaffold(
      appBar: AppBar(
        titleSpacing: 0,
        title: Text(
          title,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.w700,
            color: AppColors.navy,
          ),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
        children: [
          _sectionTitle('Receiver Details'),
          Container(
            padding: const EdgeInsets.fromLTRB(14, 6, 14, 14),
            decoration: BoxDecoration(
              color: AppColors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: _kBorder),
            ),
            child: Column(
              children: [
                Row(
                  children: [
                    Checkbox(
                      value: _useAccount,
                      activeColor: AppColors.coral,
                      onChanged: (v) => _toggleAccount(v ?? false),
                    ),
                    const Text(
                      'Use my account details',
                      style: TextStyle(fontSize: 14, color: AppColors.navy),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                TextField(
                  controller: _nameCtrl,
                  textCapitalization: TextCapitalization.words,
                  decoration: _dec('Receiver name *'),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _phoneCtrl,
                  keyboardType: TextInputType.phone,
                  decoration: _dec("Receiver's number *").copyWith(
                    suffixIcon: const Icon(
                      Icons.contact_page_outlined,
                      color: AppColors.subtle,
                    ),
                  ),
                ),
              ],
            ),
          ),
          _sectionTitle('Location Details'),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppColors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: _kBorder),
            ),
            child: Column(
              children: [
                Row(
                  children: [
                    _kindOption('home', Icons.home_outlined, 'House'),
                    const SizedBox(width: 8),
                    _kindOption('work', Icons.work_outline, 'Office'),
                    const SizedBox(width: 8),
                    _kindOption('other', Icons.navigation_outlined, 'Other'),
                  ],
                ),
                const SizedBox(height: 14),
                TextField(
                  controller: _buildingCtrl,
                  decoration: _dec('Building / Floor *'),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _streetCtrl,
                  decoration: _dec('Street (Recommended)'),
                ),
                const SizedBox(height: 12),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: TextField(
                        readOnly: true,
                        maxLines: 3,
                        controller: _areaCtrl,
                        decoration: _dec('Area/Locality'),
                      ),
                    ),
                    const SizedBox(width: 10),
                    _miniMap(),
                  ],
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _saveAsCtrl,
                  decoration: _dec('Save address as *'),
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),
          SizedBox(
            height: 52,
            child: ElevatedButton(
              onPressed: _saving ? null : _save,
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.coral,
                foregroundColor: Colors.white,
                disabledBackgroundColor: AppColors.coral.withValues(alpha: 0.5),
                elevation: 0,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
              ),
              child: _saving
                  ? const SizedBox(
                      width: 22,
                      height: 22,
                      child: CircularProgressIndicator(
                        strokeWidth: 2.4,
                        color: Colors.white,
                      ),
                    )
                  : const Text(
                      'Save Address',
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
            ),
          ),
        ],
      ),
    );
  }
}
