import 'package:flutter/material.dart';
import 'package:geocoding/geocoding.dart';
import 'package:latlong2/latlong.dart';
import '../../core/di/injection.dart';
import '../../core/error/failures.dart';
import '../../core/theme/app_theme.dart';
import '../../domain/entities/entities.dart';
import '../../domain/usecases/usecases.dart';
import '../widgets/pin_sheet.dart';

String _errorMessage(Object e) => e is Failure ? e.message : e.toString().replaceFirst('Exception: ', '');

IconData _labelIcon(String label) {
  switch (label) {
    case 'work':
      return Icons.work_outline;
    case 'other':
      return Icons.location_on_outlined;
    default:
      return Icons.home_outlined;
  }
}

/// Saved address book. Tap an address to use it and go back.
/// Like Swiggy: Home / Work / Other + map pin.
class AddressScreen extends StatefulWidget {
  const AddressScreen({super.key});

  @override
  State<AddressScreen> createState() => _AddressScreenState();
}

class _AddressScreenState extends State<AddressScreen> {
  List<CustomerAddress>? _addresses;
  String? _error;
  bool _loading = true;
  bool _adding = false;
  bool _saving = false;

  String _label = 'home';
  final _flatCtrl = TextEditingController();
  final _addressCtrl = TextEditingController();
  final _landmarkCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  LatLng? _pin;
  bool _fillingAddress = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _flatCtrl.dispose();
    _addressCtrl.dispose();
    _landmarkCtrl.dispose();
    _phoneCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final list = await sl<GetAddresses>().call();
      if (!mounted) return;
      setState(() {
        _addresses = list;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = _errorMessage(e);
        _loading = false;
      });
    }
  }

  Future<void> _pickPin() async {
    final pin = await showModalBottomSheet<LatLng>(
      context: context,
      isScrollControlled: true,
      builder: (_) => const PinSheet(),
    );
    if (pin == null || !mounted) return;
    setState(() {
      _pin = pin;
      _fillingAddress = true;
    });
    // Pin to words, like Swiggy. Manual typing still works if this fails.
    try {
      final marks = await Geocoding().placemarkFromCoordinates(pin.latitude, pin.longitude);
      if (!mounted) return;
      if (marks.isNotEmpty) {
        final m = marks.first;
        final parts = [
          if ((m.street ?? '').isNotEmpty) m.street!,
          if ((m.locality ?? '').isNotEmpty) m.locality!,
          if ((m.postalCode ?? '').isNotEmpty) m.postalCode!,
        ];
        if (parts.isNotEmpty && _addressCtrl.text.trim().isEmpty) {
          _addressCtrl.text = parts.join(', ');
        }
      }
    } catch (_) {
      // Keep manual entry.
    } finally {
      if (mounted) setState(() => _fillingAddress = false);
    }
  }

  Future<void> _save() async {
    if (_addressCtrl.text.trim().length < 5) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter full address or pick it on the map')),
      );
      return;
    }
    if (_pin == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Pick location on the map first')),
      );
      return;
    }
    setState(() => _saving = true);
    try {
      await sl<SaveAddress>().call(
        label: _label,
        flat: _flatCtrl.text.trim().isEmpty ? null : _flatCtrl.text.trim(),
        address: _addressCtrl.text.trim(),
        landmark: _landmarkCtrl.text.trim().isEmpty ? null : _landmarkCtrl.text.trim(),
        phone: _phoneCtrl.text.trim().isEmpty ? null : _phoneCtrl.text.trim(),
        lat: _pin!.latitude,
        lng: _pin!.longitude,
      );
      if (!mounted) return;
      setState(() {
        _adding = false;
        _saving = false;
        _flatCtrl.clear();
        _addressCtrl.clear();
        _landmarkCtrl.clear();
        _phoneCtrl.clear();
        _pin = null;
      });
      await _load();
    } catch (e) {
      if (!mounted) return;
      setState(() => _saving = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_errorMessage(e)), backgroundColor: AppColors.danger),
      );
    }
  }

  Future<void> _delete(CustomerAddress a) async {
    try {
      await sl<DeleteAddress>().call(a.id);
      await _load();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_errorMessage(e)), backgroundColor: AppColors.danger),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('My Addresses')),
      body: _loading
          ? ListView.builder(
              padding: const EdgeInsets.all(16),
              itemCount: 3,
              itemBuilder: (_, _) => Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(height: 16, width: 100, decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(6))),
                      const SizedBox(height: 8),
                      Container(height: 12, width: double.infinity, decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(6))),
                    ],
                  ),
                ),
              ),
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
                  padding: const EdgeInsets.all(16),
                  children: [
                    if ((_addresses ?? []).isEmpty && !_adding)
                      const Padding(
                        padding: EdgeInsets.symmetric(vertical: 24),
                        child: Center(
                          child: Text('No saved addresses yet', style: TextStyle(color: AppColors.subtle)),
                        ),
                      ),
                    for (final a in _addresses ?? [])
                      Card(
                        margin: const EdgeInsets.only(bottom: 8),
                        child: ListTile(
                          leading: Icon(_labelIcon(a.label), color: AppColors.coral),
                          title: Text(a.label.toUpperCase(),
                              style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12, color: AppColors.coral)),
                          subtitle: Text(a.title, maxLines: 2, overflow: TextOverflow.ellipsis),
                          trailing: IconButton(
                            icon: const Icon(Icons.delete_outline, color: AppColors.danger),
                            onPressed: () => _delete(a),
                          ),
                          onTap: () => Navigator.of(context).pop(a),
                        ),
                      ),
                    if (!_adding) ...[
                      const SizedBox(height: 8),
                      OutlinedButton.icon(
                        onPressed: () => setState(() => _adding = true),
                        icon: const Icon(Icons.add),
                        label: const Text('Add new address'),
                      ),
                    ] else ...[
                      const SizedBox(height: 16),
                      const Text('Save as', style: TextStyle(fontWeight: FontWeight.w600, color: AppColors.navy)),
                      const SizedBox(height: 8),
                      Row(
                        children: ['home', 'work', 'other'].map((l) {
                          final selected = _label == l;
                          return Padding(
                            padding: const EdgeInsets.only(right: 8),
                            child: ChoiceChip(
                              label: Text(l.toUpperCase()),
                              selected: selected,
                              selectedColor: AppColors.coral,
                              labelStyle: TextStyle(
                                color: selected ? Colors.white : AppColors.navy,
                                fontWeight: FontWeight.w600,
                              ),
                              onSelected: (_) => setState(() => _label = l),
                            ),
                          );
                        }).toList(),
                      ),
                      const SizedBox(height: 12),
                      OutlinedButton.icon(
                        onPressed: _pickPin,
                        icon: const Icon(Icons.map_outlined),
                        label: Text(_pin == null
                            ? 'Pick location on map'
                            : 'Pin: ${_pin!.latitude.toStringAsFixed(4)}, ${_pin!.longitude.toStringAsFixed(4)} (change)'),
                      ),
                      if (_fillingAddress)
                        const Padding(
                          padding: EdgeInsets.only(top: 8),
                          child: Text('Reading address from pin...', style: TextStyle(color: AppColors.subtle, fontSize: 12)),
                        ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _flatCtrl,
                        decoration: const InputDecoration(labelText: 'Flat / House no (optional)', prefixIcon: Icon(Icons.home_outlined)),
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _addressCtrl,
                        maxLines: 2,
                        decoration: const InputDecoration(labelText: 'Full address *', prefixIcon: Icon(Icons.location_on_outlined)),
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _landmarkCtrl,
                        decoration: const InputDecoration(labelText: 'Landmark (optional)', prefixIcon: Icon(Icons.place_outlined)),
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _phoneCtrl,
                        keyboardType: TextInputType.phone,
                        decoration: const InputDecoration(labelText: 'Phone (optional)', prefixIcon: Icon(Icons.phone_outlined)),
                      ),
                      const SizedBox(height: 16),
                      Row(
                        children: [
                          Expanded(
                            child: TextButton(
                              onPressed: _saving ? null : () => setState(() => _adding = false),
                              child: const Text('Cancel'),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: ElevatedButton(
                              onPressed: _saving ? null : _save,
                              child: Text(_saving ? 'Saving...' : 'Save'),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ],
                ),
    );
  }
}
