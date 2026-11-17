import 'dart:async';
import '../../core/widgets/toast.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../core/config/location_prefs.dart';
import '../../data/datasources/api_client.dart';
import '../../domain/entities/entities.dart';
import '../../domain/usecases/usecases.dart';
import 'address_details_screen.dart';

const _kBorder = Color(0xFFD9DCE1);
const _kGrey = Color(0xFFF2F3F5);

class LocationResult {
  final String label;
  final String subtitle;
  final double? lat;
  final double? lng;
  LocationResult({
    required this.label,
    required this.subtitle,
    this.lat,
    this.lng,
  });
}

// ---------------------------------------------------------------------------
// Screen 1: Select Your Location (search, turn on location, saved addresses)
// ---------------------------------------------------------------------------

class LocationScreen extends StatefulWidget {
  /// After Confirm on the pin map, open the address details form.
  /// Used when this screen is opened from the cart.
  final bool detailsAfterPick;
  const LocationScreen({super.key, this.detailsAfterPick = false});

  @override
  State<LocationScreen> createState() => _LocationScreenState();
}

class _LocationScreenState extends State<LocationScreen> {
  bool _loading = true;
  bool _searching = false;
  bool _locating = false;
  List<CustomerAddress> _saved = const [];
  List<LocationResult> _results = const [];
  List<Map<String, dynamic>> _recents = const [];
  final _searchCtrl = TextEditingController();
  String? _selectedLabel;
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    _searchCtrl.addListener(_onSearchType);
    _init();
  }

  void _onSearchType() {
    _debounce?.cancel();
    final q = _searchCtrl.text.trim();
    if (q.isEmpty) {
      if (mounted && _results.isNotEmpty) setState(() => _results = const []);
      return;
    }
    _debounce = Timer(const Duration(milliseconds: 350), () => _search());
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _searchCtrl.removeListener(_onSearchType);
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _init() async {
    try {
      final list = await sl<GetAddresses>().call();
      if (mounted) setState(() => _saved = list);
    } catch (_) {}
    try {
      final addr = await LocationPrefs.address();
      if (mounted && addr != null) setState(() => _selectedLabel = addr);
    } catch (_) {}
    try {
      final recents = await LocationPrefs.recents();
      if (mounted) setState(() => _recents = recents);
    } catch (_) {}
    if (mounted) setState(() => _loading = false);
  }

  void _toast(String msg) {
    if (!mounted) return;
    showAppToast(context, msg);
  }

  /// Turn on location: ask permission, read GPS, open the pin map there.
  Future<void> _locate() async {
    if (_locating) return;
    setState(() => _locating = true);
    try {
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) {
        perm = await Geolocator.requestPermission();
      }
      if (perm == LocationPermission.deniedForever) {
        _toast('Location is blocked. Allow it in app settings.');
        await Geolocator.openAppSettings();
        return;
      }
      final ok =
          perm == LocationPermission.whileInUse ||
              perm == LocationPermission.always;
      if (!ok) return;
      if (!await Geolocator.isLocationServiceEnabled()) {
        _toast('Please turn on GPS / location services.');
        await Geolocator.openLocationSettings();
        return;
      }
      final pos = await Geolocator.getCurrentPosition();
      await _openMap(
        LatLng(pos.latitude, pos.longitude),
        title: 'Current location',
      );
    } catch (_) {
      _toast('Could not get your location. Try again.');
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  Future<void> _openMap(
    LatLng at, {
    String title = '',
    String subtitle = '',
  }) async {
    if (!mounted) return;
    final picked = await Navigator.of(context).push<PickedLocation>(
      MaterialPageRoute(
        builder: (_) => _PinMapScreen(
          initial: at,
          initialTitle: title,
          initialSubtitle: subtitle,
        ),
      ),
    );
    if (picked == null || !mounted) return;
    if (widget.detailsAfterPick) {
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
      if (saved == null || !mounted) return;
      Navigator.of(context).pop(saved);
      return;
    }
    await LocationPrefs.save(
      address: picked.label,
      lat: picked.point.latitude,
      lng: picked.point.longitude,
      label: picked.label,
      subtitle: picked.subtitle.isEmpty ? picked.label : picked.subtitle,
    );
    if (mounted) Navigator.of(context).pop(true);
  }

  Future<void> _search() async {
    final q = _searchCtrl.text.trim();
    if (q.isEmpty) {
      if (mounted) setState(() => _results = const []);
      return;
    }
    setState(() => _searching = true);
    try {
      await sl<ApiClient>().init();
      final data = await sl<ApiClient>().get(
        '/customer/search-area',
        query: {'q': q},
      );
      final list = <LocationResult>[];
      for (final item in (data as List<dynamic>? ?? const [])) {
        final m = item as Map<dynamic, dynamic>;
        list.add(
          LocationResult(
            label: m['label']?.toString() ?? '',
            subtitle: m['subtitle']?.toString() ?? '',
            lat: (m['lat'] as num?)?.toDouble(),
            lng: (m['lng'] as num?)?.toDouble(),
          ),
        );
      }
      if (mounted) setState(() => _results = list);
    } catch (_) {
      if (mounted) setState(() => _results = const []);
    }
    if (mounted) setState(() => _searching = false);
  }

  Future<void> _select(LocationResult r) async {
    await LocationPrefs.addRecent(
      label: r.label,
      subtitle: r.subtitle,
      lat: r.lat,
      lng: r.lng,
    );
    // With coordinates: let the user fine-tune the pin, like Swiggy.
    if (r.lat != null && r.lng != null) {
      await _openMap(
        LatLng(r.lat!, r.lng!),
        title: r.label,
        subtitle: r.subtitle,
      );
      await _reloadRecents();
      return;
    }
    await LocationPrefs.save(
      address: r.label,
      lat: r.lat,
      lng: r.lng,
      label: r.label,
      subtitle: r.subtitle,
    );
    if (mounted) Navigator.of(context).pop(true);
  }

  Future<void> _selectSaved(CustomerAddress a) async {
    if (widget.detailsAfterPick) {
      if (mounted) Navigator.of(context).pop(a);
      return;
    }
    await LocationPrefs.save(
      address: a.address,
      lat: a.lat,
      lng: a.lng,
      label: a.label,
      subtitle: a.title,
    );
    if (mounted) Navigator.of(context).pop(true);
  }

  Future<void> _reloadRecents() async {
    try {
      final list = await LocationPrefs.recents();
      if (mounted) setState(() => _recents = list);
    } catch (_) {}
  }

  Future<void> _openRecent(Map<String, dynamic> r) async {
    final label = r['label']?.toString() ?? '';
    final subtitle = r['subtitle']?.toString() ?? '';
    final lat = (r['lat'] as num?)?.toDouble();
    final lng = (r['lng'] as num?)?.toDouble();
    if (lat != null && lng != null) {
      await _openMap(LatLng(lat, lng), title: label, subtitle: subtitle);
      return;
    }
    _searchCtrl.text = label;
  }

  Future<void> _addNewAddress() async {
    LatLng? start;
    try {
      final lat = await LocationPrefs.lat();
      final lng = await LocationPrefs.lng();
      if (lat != null && lng != null) start = LatLng(lat, lng);
    } catch (_) {}
    if (!mounted) return;
    final picked = await pickLocationOnMap(context, initial: start);
    if (picked == null || !mounted) return;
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
    if (saved == null || !mounted) return;
    if (widget.detailsAfterPick) {
      Navigator.of(context).pop(saved);
      return;
    }
    try {
      final list = await sl<GetAddresses>().call();
      if (mounted) setState(() => _saved = list);
    } catch (_) {}
  }

  Future<void> _deleteSaved(CustomerAddress a) async {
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
      final list = await sl<GetAddresses>().call();
      if (mounted) setState(() => _saved = list);
    } catch (_) {
      _toast('Could not delete address');
    }
  }

  Widget _searchField() {
    return Container(
      padding: const EdgeInsets.only(left: 16, right: 6),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: _kBorder, width: 1.2),
      ),
      child: Row(
        children: [
          Expanded(
            child: TextField(
              controller: _searchCtrl,
              style: const TextStyle(fontSize: 14, color: AppColors.navy),
              decoration: const InputDecoration(
                hintText: 'Search an area or address',
                hintStyle: TextStyle(fontSize: 14, color: AppColors.subtle),
                border: InputBorder.none,
                enabledBorder: InputBorder.none,
                focusedBorder: InputBorder.none,
                contentPadding: EdgeInsets.symmetric(vertical: 16),
              ),
              textInputAction: TextInputAction.search,
              onSubmitted: (_) => _search(),
            ),
          ),
          IconButton(
            icon: const Icon(Icons.search, color: AppColors.subtle, size: 24),
            onPressed: _search,
          ),
        ],
      ),
    );
  }

  Widget _actionCard({
    required IconData icon,
    required String label,
    required VoidCallback onTap,
    bool loading = false,
  }) {
    return GestureDetector(
      onTap: loading ? null : onTap,
      child: Container(
        height: 96,
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: _kBorder, width: 1.2),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (loading)
              const SizedBox(
                width: 22,
                height: 22,
                child: CircularProgressIndicator(
                  strokeWidth: 2.2,
                  color: AppColors.coral,
                ),
              )
            else
              Icon(icon, color: AppColors.coral, size: 24),
            const Spacer(),
            Text(
              label,
              maxLines: 2,
              style: const TextStyle(
                fontSize: 13.5,
                height: 1.25,
                fontWeight: FontWeight.w700,
                color: AppColors.navy,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _heading(String t) => Padding(
    padding: const EdgeInsets.fromLTRB(4, 20, 0, 10),
    child: Text(
      t,
      style: const TextStyle(
        fontSize: 11.5,
        letterSpacing: 0.9,
        fontWeight: FontWeight.w800,
        color: AppColors.subtle,
      ),
    ),
  );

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

  IconData _savedIcon(String label) {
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

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(6, 6, 16, 4),
              child: Row(
                children: [
                  IconButton(
                    icon: const Icon(Icons.arrow_back, color: AppColors.navy),
                    onPressed: () => Navigator.of(context).pop(false),
                  ),
                  const Expanded(
                    child: Text(
                      'Select Your Location',
                      style: TextStyle(
                        fontSize: 19,
                        fontWeight: FontWeight.w800,
                        color: AppColors.navy,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            if (_searching)
              const LinearProgressIndicator(
                minHeight: 2,
                color: AppColors.coral,
                backgroundColor: Colors.transparent,
              ),
            Expanded(
              child: _loading
                  ? const Center(
                      child: CircularProgressIndicator(color: AppColors.coral),
                    )
                  : ListView(
                      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
                      children: [
                        _searchField(),
                        const SizedBox(height: 14),
                        Row(
                          children: [
                            Expanded(
                              child: _actionCard(
                                icon: Icons.my_location,
                                label: 'Use Current\nLocation',
                                onTap: _locate,
                                loading: _locating,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: _actionCard(
                                icon: Icons.add_box_outlined,
                                label: 'Add New\nAddress',
                                onTap: _addNewAddress,
                              ),
                            ),
                          ],
                        ),
                        if (_results.isNotEmpty) ...[
                          _heading('SEARCH RESULTS'),
                          _group([
                            for (final r in _results)
                              _AddressTile(
                                icon: Icons.location_on_outlined,
                                title: r.label,
                                subtitle: r.subtitle,
                                onTap: () => _select(r),
                              ),
                          ]),
                        ],
                        if (_saved.isNotEmpty) ...[
                          _heading('SAVED ADDRESSES'),
                          _group([
                            for (final a in _saved)
                              _AddressTile(
                                icon: _savedIcon(a.label),
                                title: _labelText(a.label),
                                subtitle: a.address,
                                selected: _selectedLabel == a.address,
                                onTap: () => _selectSaved(a),
                                trailing: PopupMenuButton<String>(
                                  icon: const Icon(
                                    Icons.more_vert,
                                    color: AppColors.navy,
                                    size: 20,
                                  ),
                                  onSelected: (v) {
                                    if (v == 'use') _selectSaved(a);
                                    if (v == 'delete') _deleteSaved(a);
                                  },
                                  itemBuilder: (_) => const [
                                    PopupMenuItem(
                                      value: 'use',
                                      child: Text('Use this address'),
                                    ),
                                    PopupMenuItem(
                                      value: 'delete',
                                      child: Text('Delete'),
                                    ),
                                  ],
                                ),
                              ),
                          ]),
                        ],
                        if (_recents.isNotEmpty) ...[
                          _heading('RECENTLY SEARCHED'),
                          _group([
                            for (final r in _recents)
                              _AddressTile(
                                icon: Icons.location_on_outlined,
                                title: r['label']?.toString() ?? '',
                                subtitle: r['subtitle']?.toString() ?? '',
                                onTap: () => _openRecent(r),
                              ),
                          ]),
                        ],
                        const SizedBox(height: 24),
                      ],
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

class _AddressTile extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final bool selected;
  final VoidCallback onTap;
  final Widget? trailing;
  const _AddressTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
    this.selected = false,
    this.trailing,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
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
                selected ? Icons.navigation : icon,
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
                          title,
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
                  if (subtitle.isNotEmpty) ...[
                    const SizedBox(height: 3),
                    Text(
                      subtitle,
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
            trailing ??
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
}

// ---------------------------------------------------------------------------
// Screen 2: move the pin, confirm the delivery spot
// ---------------------------------------------------------------------------

class PickedLocation {
  final LatLng point;
  final String label;
  final String subtitle;
  const PickedLocation({
    required this.point,
    required this.label,
    required this.subtitle,
  });
}

Future<PickedLocation?> pickLocationOnMap(
  BuildContext context, {
  LatLng? initial,
}) {
  return Navigator.of(context).push<PickedLocation>(
    MaterialPageRoute(
      builder: (_) => _PinMapScreen(
        initial: initial ?? const LatLng(13.0827, 80.2707),
        pickMode: true,
      ),
    ),
  );
}

class _PinMapScreen extends StatefulWidget {
  final LatLng initial;
  final String initialTitle;
  final String initialSubtitle;
  final bool pickMode;
  const _PinMapScreen({
    required this.initial,
    this.initialTitle = '',
    this.initialSubtitle = '',
    this.pickMode = false,
  });

  @override
  State<_PinMapScreen> createState() => _PinMapScreenState();
}

class _PinMapScreenState extends State<_PinMapScreen> {
  final _map = MapController();
  late LatLng _center = widget.initial;
  bool _moving = false;
  bool _resolving = true;
  bool _saving = false;
  bool _showHint = true;
  late String _title = widget.initialTitle;
  late String _full = widget.initialSubtitle;
  int _seq = 0;
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    _resolve();
    WidgetsBinding.instance.addPostFrameCallback((_) => _maybePromptLocation());
  }

  Future<void> _maybePromptLocation() async {
    if (!widget.pickMode) return;
    bool serviceOn = true;
    var perm = LocationPermission.denied;
    try {
      serviceOn = await Geolocator.isLocationServiceEnabled();
      perm = await Geolocator.checkPermission();
    } catch (_) {}
    final allowed =
        perm == LocationPermission.whileInUse ||
        perm == LocationPermission.always;
    if (serviceOn && allowed) return;
    if (!mounted) return;
    final result = await showModalBottomSheet<Object>(
      context: context,
      isScrollControlled: true,
      isDismissible: false,
      enableDrag: false,
      useSafeArea: true,
      backgroundColor: Colors.transparent,
      barrierColor: Colors.black.withValues(alpha: 0.45),
      builder: (_) => const _LocationOffSheet(),
    );
    if (!mounted || result == null) return;
    if (result is Position) {
      final at = LatLng(result.latitude, result.longitude);
      _center = at;
      _map.move(at, 17);
      _resolve();
    } else if (result is LocationResult) {
      if (result.lat != null && result.lng != null) {
        final at = LatLng(result.lat!, result.lng!);
        _center = at;
        _map.move(at, 17);
        _resolve();
      }
    }
  }

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }

  Future<void> _resolve() async {
    final mine = ++_seq;
    if (mounted) setState(() => _resolving = true);
    String title = '';
    String full = '';
    try {
      await sl<ApiClient>().init();
      final data = await sl<ApiClient>().get(
        '/customer/reverse-geocode',
        query: {
          'lat': _center.latitude.toString(),
          'lng': _center.longitude.toString(),
        },
      );
      final m = data as Map<dynamic, dynamic>? ?? const {};
      title = m['label']?.toString().trim() ?? '';
      full = m['subtitle']?.toString().trim() ?? '';
    } catch (_) {}
    if (!mounted || mine != _seq) return; // a newer move won
    setState(() {
      final newTitle = title.isEmpty
          ? (_title.isNotEmpty ? _title : 'Selected location')
          : title;
      _title = newTitle;
      _full = full.isNotEmpty
          ? full
          : (title.isEmpty ? _full : newTitle);
      _resolving = false;
    });
  }

  void _scheduleResolve({int ms = 250}) {
    _debounce?.cancel();
    _debounce = Timer(Duration(milliseconds: ms), _resolve);
  }

  void _onMapEvent(MapEvent e) {
    if (e.source == MapEventSource.mapController) return;
    if (e is MapEventMoveStart) {
      _debounce?.cancel();
      if (!_moving || _showHint) {
        setState(() {
          _moving = true;
          _showHint = false;
        });
      }
      return;
    }
    if (e is MapEventMove) {
      _center = e.camera.center;
      if (_debounce == null || !_debounce!.isActive) {
        _scheduleResolve(ms: 400);
      }
      return;
    }
    if (e is MapEventMoveEnd ||
        e is MapEventFlingAnimationEnd ||
        e is MapEventDoubleTapZoomEnd) {
      _center = e.camera.center;
      setState(() => _moving = false);
      _scheduleResolve(ms: 150);
    }
  }

  Future<void> _recenter() async {
    try {
      final perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied ||
          perm == LocationPermission.deniedForever) {
        return;
      }
      final pos = await Geolocator.getCurrentPosition();
      final at = LatLng(pos.latitude, pos.longitude);
      _center = at;
      _map.move(at, 17);
      _resolve();
    } catch (_) {}
  }

  Future<void> _confirm() async {
    if (_saving || _resolving) return;
    setState(() => _saving = true);
    HapticFeedback.mediumImpact();
    try {
      if (mounted) {
        Navigator.of(context).pop(
          PickedLocation(point: _center, label: _title, subtitle: _full),
        );
      }
    } catch (_) {
      if (mounted) setState(() => _saving = false);
    }
  }

  Widget _roundBtn({required IconData icon, required VoidCallback onTap}) =>
      GestureDetector(
        onTap: onTap,
        child: Container(
          width: 48,
          height: 48,
          decoration: BoxDecoration(
            color: AppColors.white,
            shape: BoxShape.circle,
            border: Border.all(color: _kBorder, width: 1.2),
            boxShadow: const [
              BoxShadow(
                color: Color(0x22000000),
                blurRadius: 8,
                offset: Offset(0, 2),
              ),
            ],
          ),
          child: Icon(icon, color: AppColors.navy, size: 24),
        ),
      );

  @override
  Widget build(BuildContext context) {
    const pinH = 66.0;
    const pinW = 44.0;
    const pinBottomPad = 0.1035;
    return Scaffold(
      body: Stack(
        fit: StackFit.expand,
        children: [
          Positioned.fill(
            child: FlutterMap(
              mapController: _map,
              options: MapOptions(
                initialCenter: widget.initial,
                initialZoom: 17,
                onMapEvent: _onMapEvent,
              ),
              children: [
                TileLayer(
                  urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                  userAgentPackageName: 'in.sopzy.customer',
                ),
              ],
            ),
          ),

          // Pin fixed at the centre: the map moves underneath it.
          Positioned.fill(
            child: IgnorePointer(
              child: Center(
                child: Stack(
                  clipBehavior: Clip.none,
                  alignment: Alignment.center,
                  children: [
                    AnimatedContainer(
                      duration: const Duration(milliseconds: 160),
                      curve: Curves.easeOut,
                      transform: Matrix4.translationValues(
                        0,
                        -(pinH * (0.5 - pinBottomPad)) - (_moving ? 12 : 0),
                        0,
                      ),
                      child: Image.asset(
                        'assets/location_pin.png',
                        width: pinW,
                        height: pinH,
                        fit: BoxFit.contain,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),

          // "Move the pin" hint above the pin.
          if (_showHint)
            Positioned.fill(
              child: Center(
                child: Transform.translate(
                  offset: const Offset(0, -(pinH + 34)),
                  child: Container(
                    padding: const EdgeInsets.fromLTRB(16, 9, 10, 9),
                    decoration: BoxDecoration(
                      color: const Color(0xFF111111),
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Text(
                          'Move the pin to change location',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(width: 8),
                        GestureDetector(
                          onTap: () => setState(() => _showHint = false),
                          child: Container(
                            width: 20,
                            height: 20,
                            decoration: const BoxDecoration(
                              shape: BoxShape.circle,
                              color: Color(0xFF3A3A3A),
                            ),
                            child: const Icon(
                              Icons.close,
                              color: Colors.white,
                              size: 13,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),

          // Top: back + search look-alike (tap goes back to the search page).
          // Positioned, otherwise the Stack shrinks to this bar's height.
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            child: SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(14, 10, 14, 0),
                child: Row(
                  children: [
                    _roundBtn(
                      icon: Icons.arrow_back,
                      onTap: () => Navigator.of(context).pop(),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: GestureDetector(
                        onTap: () => Navigator.of(context).pop(),
                        child: Container(
                          height: 48,
                          padding: const EdgeInsets.symmetric(horizontal: 16),
                          decoration: BoxDecoration(
                            color: AppColors.white,
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(color: _kBorder, width: 1.2),
                            boxShadow: const [
                              BoxShadow(
                                color: Color(0x22000000),
                                blurRadius: 8,
                                offset: Offset(0, 2),
                              ),
                            ],
                          ),
                          child: const Row(
                            children: [
                              Expanded(
                                child: Text(
                                  'Search an area or address',
                                  style: TextStyle(
                                    fontSize: 14,
                                    color: AppColors.subtle,
                                  ),
                                ),
                              ),
                              Icon(Icons.search, color: AppColors.subtle),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),

          // Bottom: current-location chip + delivery card.
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    GestureDetector(
                      onTap: _recenter,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 18,
                          vertical: 11,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.white,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: _kBorder, width: 1.2),
                          boxShadow: const [
                            BoxShadow(
                              color: Color(0x22000000),
                              blurRadius: 8,
                              offset: Offset(0, 2),
                            ),
                          ],
                        ),
                        child: const Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(
                              Icons.my_location,
                              color: AppColors.coral,
                              size: 20,
                            ),
                            SizedBox(width: 10),
                            Text(
                              'Current location',
                              style: TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w600,
                                color: AppColors.navy,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Container(
                      decoration: BoxDecoration(
                        color: AppColors.white,
                        borderRadius: BorderRadius.circular(22),
                        border: Border.all(color: _kBorder, width: 1.2),
                        boxShadow: const [
                          BoxShadow(
                            color: Color(0x2A000000),
                            blurRadius: 16,
                            offset: Offset(0, 4),
                          ),
                        ],
                      ),
                      clipBehavior: Clip.antiAlias,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Container(
                            width: double.infinity,
                            color: _kGrey,
                            padding: const EdgeInsets.symmetric(
                              horizontal: 18,
                              vertical: 11,
                            ),
                            child: const Text(
                              'Order will be delivered here',
                              style: TextStyle(
                                fontSize: 13,
                                color: AppColors.subtle,
                              ),
                            ),
                          ),
                          Padding(
                            padding: const EdgeInsets.fromLTRB(18, 16, 18, 16),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    const Icon(
                                      Icons.location_on,
                                      color: AppColors.coral,
                                      size: 24,
                                    ),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: Text(
                                        _resolving ? 'Locating...' : _title,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontSize: 18,
                                          fontWeight: FontWeight.w800,
                                          color: AppColors.navy,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 4),
                                Padding(
                                  padding: const EdgeInsets.only(left: 2),
                                  child: Text(
                                    _resolving
                                        ? 'Finding the address for this pin'
                                        : (_full.isEmpty
                                        ? 'Move the pin to your exact spot'
                                        : _full),
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 13,
                                      height: 1.3,
                                      color: AppColors.subtle,
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 14),
                                SizedBox(
                                  width: double.infinity,
                                  height: 50,
                                  child: ElevatedButton(
                                    onPressed: (_resolving || _saving)
                                        ? null
                                        : _confirm,
                                    style: ElevatedButton.styleFrom(
                                      backgroundColor: AppColors.coral,
                                      disabledBackgroundColor: AppColors.coral
                                          .withValues(alpha: 0.5),
                                      foregroundColor: Colors.white,
                                      disabledForegroundColor: Colors.white,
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
                                      'Confirm & proceed',
                                      style: TextStyle(
                                        fontSize: 16,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
class _LocationOffSheet extends StatefulWidget {
  const _LocationOffSheet();

  @override
  State<_LocationOffSheet> createState() => _LocationOffSheetState();
}

class _LocationOffSheetState extends State<_LocationOffSheet> {
  final _searchCtrl = TextEditingController();
  List<LocationResult> _results = const [];
  bool _searching = false;
  bool _turningOn = false;
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    _searchCtrl.addListener(_onType);
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _searchCtrl.removeListener(_onType);
    _searchCtrl.dispose();
    super.dispose();
  }

  void _onType() {
    _debounce?.cancel();
    final q = _searchCtrl.text.trim();
    if (q.isEmpty) {
      if (mounted && _results.isNotEmpty) setState(() => _results = const []);
      return;
    }
    _debounce = Timer(const Duration(milliseconds: 350), _search);
  }

  Future<void> _search() async {
    final q = _searchCtrl.text.trim();
    if (q.isEmpty) return;
    setState(() => _searching = true);
    try {
      await sl<ApiClient>().init();
      final data = await sl<ApiClient>().get(
        '/customer/search-area',
        query: {'q': q},
      );
      final list = <LocationResult>[];
      for (final item in (data as List<dynamic>? ?? const [])) {
        final m = item as Map<dynamic, dynamic>;
        list.add(
          LocationResult(
            label: m['label']?.toString() ?? '',
            subtitle: m['subtitle']?.toString() ?? '',
            lat: (m['lat'] as num?)?.toDouble(),
            lng: (m['lng'] as num?)?.toDouble(),
          ),
        );
      }
      if (mounted) setState(() => _results = list);
    } catch (_) {
      if (mounted) setState(() => _results = const []);
    }
    if (mounted) setState(() => _searching = false);
  }

  Future<void> _turnOn() async {
    if (_turningOn) return;
    setState(() => _turningOn = true);
    try {
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) {
        perm = await Geolocator.requestPermission();
      }
      if (perm == LocationPermission.deniedForever) {
        await Geolocator.openAppSettings();
        return;
      }
      final allowed =
          perm == LocationPermission.whileInUse ||
          perm == LocationPermission.always;
      if (!allowed) return;
      if (!await Geolocator.isLocationServiceEnabled()) {
        await Geolocator.openLocationSettings();
        return;
      }
      final pos = await Geolocator.getCurrentPosition();
      if (mounted) Navigator.of(context).pop(pos);
    } catch (_) {
      if (mounted) {
        showAppToast(context, 'Could not get your location');
      }
    } finally {
      if (mounted) setState(() => _turningOn = false);
    }
  }

  Widget _searchField() {
    return Container(
      padding: const EdgeInsets.only(left: 16, right: 6),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: _kBorder, width: 1.2),
      ),
      child: Row(
        children: [
          Expanded(
            child: TextField(
              controller: _searchCtrl,
              style: const TextStyle(fontSize: 14, color: AppColors.navy),
              decoration: const InputDecoration(
                hintText: 'Search an area or address',
                hintStyle: TextStyle(fontSize: 14, color: AppColors.subtle),
                border: InputBorder.none,
                enabledBorder: InputBorder.none,
                focusedBorder: InputBorder.none,
                contentPadding: EdgeInsets.symmetric(vertical: 15),
              ),
              textInputAction: TextInputAction.search,
              onSubmitted: (_) => _search(),
            ),
          ),
          IconButton(
            icon: const Icon(Icons.search, color: AppColors.subtle, size: 24),
            onPressed: _search,
          ),
        ],
      ),
    );
  }

  Widget _resultTile(LocationResult r) {
    return InkWell(
      onTap: () => Navigator.of(context).pop(r),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(4, 10, 4, 10),
        child: Row(
          children: [
            const Icon(
              Icons.location_on_outlined,
              color: AppColors.coral,
              size: 22,
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    r.label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: AppColors.navy,
                    ),
                  ),
                  if (r.subtitle.isNotEmpty)
                    Text(
                      r.subtitle,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.subtle,
                      ),
                    ),
                ],
              ),
            ),
            const Icon(
              Icons.chevron_right,
              size: 20,
              color: AppColors.subtle,
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(
        bottom: MediaQuery.viewInsetsOf(context).bottom,
      ),
      child: SafeArea(
        top: false,
        child: Container(
          decoration: const BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [Color(0xFFFFE4D3), Color(0xFFFFF7F2)],
            ),
            borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 22, 16, 18),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Find the\nnearest restaurants',
                            style: TextStyle(
                              fontSize: 22,
                              height: 1.15,
                              fontWeight: FontWeight.w800,
                              color: AppColors.navy,
                            ),
                          ),
                          const SizedBox(height: 14),
                          ElevatedButton(
                            onPressed: _turningOn ? null : _turnOn,
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppColors.coral,
                              foregroundColor: Colors.white,
                              elevation: 0,
                              padding: const EdgeInsets.symmetric(
                                horizontal: 18,
                                vertical: 14,
                              ),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(14),
                              ),
                            ),
                            child: _turningOn
                                ? const SizedBox(
                                    width: 18,
                                    height: 18,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2.2,
                                      color: Colors.white,
                                    ),
                                  )
                                : const Text(
                                    'Turn on device location',
                                    style: TextStyle(
                                      fontSize: 13.5,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    SizedBox(
                      width: 104,
                      height: 104,
                      child: Stack(
                        alignment: Alignment.center,
                        children: [
                          Container(
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.55),
                              borderRadius: BorderRadius.circular(20),
                            ),
                          ),
                          Positioned(
                            right: 6,
                            top: 8,
                            child: Icon(
                              Icons.map_outlined,
                              size: 66,
                              color: AppColors.coral.withValues(alpha: 0.30),
                            ),
                          ),
                          const Icon(
                            Icons.location_on,
                            size: 58,
                            color: AppColors.coral,
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              Container(
                width: double.infinity,
                color: AppColors.white,
                padding: const EdgeInsets.fromLTRB(16, 14, 16, 18),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    _searchField(),
                    if (_searching)
                      const Padding(
                        padding: EdgeInsets.only(top: 8),
                        child: LinearProgressIndicator(
                          minHeight: 2,
                          color: AppColors.coral,
                          backgroundColor: Colors.transparent,
                        ),
                      ),
                    if (_results.isNotEmpty)
                      ConstrainedBox(
                        constraints: const BoxConstraints(maxHeight: 190),
                        child: ListView.builder(
                          shrinkWrap: true,
                          padding: const EdgeInsets.only(top: 6),
                          itemCount: _results.length,
                          itemBuilder: (_, i) => _resultTile(_results[i]),
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
