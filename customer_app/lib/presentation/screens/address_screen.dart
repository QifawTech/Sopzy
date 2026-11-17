import 'package:flutter/material.dart';
import '../../core/widgets/toast.dart';
import 'package:latlong2/latlong.dart';
import '../../core/config/location_prefs.dart';
import '../../core/di/injection.dart';
import '../../core/error/failures.dart';
import '../../core/theme/app_theme.dart';
import '../../domain/entities/entities.dart';
import '../../domain/usecases/usecases.dart';
import 'address_details_screen.dart';
import 'location_screen.dart';

const _kBorder = Color(0xFFD9DCE1);
const _kGrey = Color(0xFFF2F3F5);

String _errorMessage(Object e) =>
    e is Failure ? e.message : e.toString().replaceFirst('Exception: ', '');

IconData _labelIcon(String label) {
  switch (label.toLowerCase()) {
    case 'home':
      return Icons.home_outlined;
    case 'work':
      return Icons.work_outline;
    default:
      return Icons.location_on_outlined;
  }
}

String _labelText(String label) {
  final t = label.trim();
  if (t.isEmpty) return 'Saved';
  return t[0].toUpperCase() + t.substring(1);
}

/// Saved address book. Tap an address to use it.
/// [selectMode] returns the picked address to the caller (cart).
class AddressScreen extends StatefulWidget {
  final bool selectMode;
  const AddressScreen({super.key, this.selectMode = false});

  @override
  State<AddressScreen> createState() => _AddressScreenState();
}

class _AddressScreenState extends State<AddressScreen> {
  List<CustomerAddress> _addresses = const [];
  String? _selectedAddress;
  String? _error;
  bool _loading = true;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final list = await sl<GetAddresses>().call();
      final selected = await LocationPrefs.address();
      if (!mounted) return;
      setState(() {
        _addresses = list;
        _selectedAddress = selected;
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

  Future<void> _use(CustomerAddress a) async {
    await LocationPrefs.save(
      address: a.address,
      lat: a.lat,
      lng: a.lng,
      label: a.label,
      subtitle: a.title,
    );
    if (!mounted) return;
    if (widget.selectMode) {
      Navigator.of(context).pop(a);
      return;
    }
    setState(() => _selectedAddress = a.address);
    showAppToast(context, 'Delivery address updated');
  }

  Future<void> _addNew() async {
    if (_saving) return;
    LatLng? initial;
    try {
      final lat = await LocationPrefs.lat();
      final lng = await LocationPrefs.lng();
      if (lat != null && lng != null) initial = LatLng(lat, lng);
    } catch (_) {}
    if (!mounted) return;
    final picked = await pickLocationOnMap(context, initial: initial);
    if (picked == null || !mounted) return;
    setState(() => _saving = true);
    final saved = await Navigator.of(context).push<CustomerAddress>(
      MaterialPageRoute(
        builder: (_) => AddressDetailsScreen(
          area: AddressArea(
            point: picked.point,
            label: picked.label,
            subtitle: picked.subtitle,
          ),
          onPickArea: (current) async {
            final again = await pickLocationOnMap(context, initial: current);
            if (again == null) return null;
            return AddressArea(
              point: again.point,
              label: again.label,
              subtitle: again.subtitle,
            );
          },
        ),
      ),
    );
    if (!mounted) return;
    setState(() => _saving = false);
    if (saved == null) return;
    await LocationPrefs.save(
      address: saved.address,
      lat: saved.lat,
      lng: saved.lng,
      label: saved.label,
      subtitle: saved.title,
    );
    if (!mounted) return;
    if (widget.selectMode) {
      Navigator.of(context).pop(saved);
      return;
    }
    setState(() => _selectedAddress = saved.address);
    await _load();
  }

  Future<void> _delete(CustomerAddress a) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete address?'),
        content: Text(a.address),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Delete'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await sl<DeleteAddress>().call(a.id);
      if (_selectedAddress == a.address) {
        await LocationPrefs.clear();
      }
      await _load();
    } catch (e) {
      if (!mounted) return;
      showAppToast(context, _errorMessage(e));
    }
  }

  Widget _group(List<Widget> rows) {
    final children = <Widget>[];
    for (var i = 0; i < rows.length; i++) {
      if (i > 0) {
        children.add(
          const Divider(
            height: 1,
            indent: 70,
            endIndent: 14,
            color: Color(0xFFECEEF1),
          ),
        );
      }
      children.add(rows[i]);
    }
    return Container(
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: _kBorder, width: 1.2),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(children: children),
    );
  }

  Widget _addressTile(CustomerAddress a) {
    final selected = _selectedAddress == a.address;
    return InkWell(
      onTap: () => _use(a),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 12, 8, 12),
        child: Row(
          children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                color: _kGrey,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(
                selected ? Icons.navigation : _labelIcon(a.label),
                color: AppColors.navy,
                size: 22,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Flexible(
                        child: Text(
                          _labelText(a.label),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 15.5,
                            fontWeight: FontWeight.w700,
                            color: AppColors.navy,
                          ),
                        ),
                      ),
                      if (selected) ...[
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 3,
                          ),
                          decoration: BoxDecoration(
                            color: const Color(0xFFD9F7E6),
                            borderRadius: BorderRadius.circular(20),
                          ),
                          child: const Text(
                            'SELECTED',
                            style: TextStyle(
                              fontSize: 9.5,
                              letterSpacing: 0.4,
                              fontWeight: FontWeight.w800,
                              color: Color(0xFF1E9E5A),
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                  if (a.address.isNotEmpty) ...[
                    const SizedBox(height: 3),
                    Text(
                      a.address,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 13,
                        height: 1.35,
                        color: AppColors.subtle,
                      ),
                    ),
                  ],
                ],
              ),
            ),
            PopupMenuButton<String>(
              icon: const Icon(
                Icons.more_vert,
                color: AppColors.navy,
                size: 20,
              ),
              onSelected: (v) {
                if (v == 'use') _use(a);
                if (v == 'delete') _delete(a);
              },
              itemBuilder: (_) => const [
                PopupMenuItem(value: 'use', child: Text('Use this address')),
                PopupMenuItem(value: 'delete', child: Text('Delete')),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _addCard() {
    return GestureDetector(
      onTap: _saving ? null : _addNew,
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: _kBorder, width: 1.2),
        ),
        child: Row(
          children: [
            const Icon(Icons.add_location_alt_outlined, color: AppColors.coral),
            const SizedBox(width: 12),
            const Expanded(
              child: Text(
                'Add New Address',
                style: TextStyle(
                  fontSize: 14.5,
                  fontWeight: FontWeight.w700,
                  color: AppColors.navy,
                ),
              ),
            ),
            if (_saving)
              const SizedBox(
                width: 18,
                height: 18,
                child: CircularProgressIndicator(
                  strokeWidth: 2.2,
                  color: AppColors.coral,
                ),
              )
            else
              const Icon(
                Icons.chevron_right,
                size: 22,
                color: AppColors.subtle,
              ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('My Addresses')),
      body: _loading
          ? const Center(
              child: CircularProgressIndicator(color: AppColors.coral),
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
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
              children: [
                if (_addresses.isEmpty)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 28),
                    child: Center(
                      child: Text(
                        'No saved addresses yet',
                        style: TextStyle(color: AppColors.subtle),
                      ),
                    ),
                  )
                else ...[
                  const Padding(
                    padding: EdgeInsets.fromLTRB(4, 8, 0, 10),
                    child: Text(
                      'SAVED ADDRESSES',
                      style: TextStyle(
                        fontSize: 11.5,
                        letterSpacing: 0.9,
                        fontWeight: FontWeight.w800,
                        color: AppColors.subtle,
                      ),
                    ),
                  ),
                  _group([for (final a in _addresses) _addressTile(a)]),
                  const SizedBox(height: 16),
                ],
                _addCard(),
              ],
            ),
    );
  }
}
