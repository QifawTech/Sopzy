import 'dart:async';
import 'dart:math' as math;

import 'package:audioplayers/audioplayers.dart';
import '../../core/widgets/toast.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../core/di/injection.dart';
import '../../core/error/failures.dart';
import '../../core/theme/app_theme.dart';
import '../../data/datasources/api_client.dart';

String _errMsg(Object e) => e is Failure ? e.message : e.toString().replaceFirst('Exception: ', '');

const _kOrangeA = Color(0xFFFFB347);
const _kOrangeB = Color(0xFFF7851A);
const _kOrangeC = Color(0xFFEF7102);
const _kGold = Color(0xFFFFD93D);

class ScratchCardModel {
  final String id;
  final String orderId;
  final double? amount;
  final String status;
  final String? expiresAt;
  ScratchCardModel({required this.id, required this.orderId, this.amount, required this.status, this.expiresAt});

  factory ScratchCardModel.fromJson(Map<String, dynamic> json) => ScratchCardModel(
    id: json['id']?.toString() ?? '',
    orderId: json['order_id']?.toString() ?? '',
    amount: (json['amount'] as num?)?.toDouble(),
    status: json['status']?.toString() ?? 'locked',
    expiresAt: json['expires_at']?.toString(),
  );
}

class ScratchCardsScreen extends StatefulWidget {
  final bool autoOpenLatest;
  const ScratchCardsScreen({super.key, this.autoOpenLatest = false});

  @override
  State<ScratchCardsScreen> createState() => _ScratchCardsScreenState();
}

class _ScratchCardsScreenState extends State<ScratchCardsScreen> {
  List<ScratchCardModel>? _cards;
  List<Map<String, dynamic>> _coupons = const [];
  bool _autoOpened = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    await sl<ApiClient>().init();
    try {
      final data = await sl<ApiClient>().get('/customer/scratch-cards');
      if (!mounted) return;
      final cards =
      (data as List).map((e) => ScratchCardModel.fromJson(e as Map<String, dynamic>)).toList();
      setState(() => _cards = cards);
      if (widget.autoOpenLatest && !_autoOpened) {
        _autoOpened = true;
        final locked = cards.where((c) => c.status == 'locked').toList();
        if (locked.isNotEmpty && mounted) _openPlay(locked.first);
      }
    } catch (_) {
      if (mounted) setState(() => _cards = const []);
    }
    try {
      final coupons = await sl<ApiClient>().get('/customer/coupons');
      if (!mounted) return;
      setState(() => _coupons = (coupons as List)
          .cast<Map<String, dynamic>>()
          .where((c) => c['status'] == 'unused')
          .toList());
    } catch (_) {}
  }

  Future<void> _openPlay(ScratchCardModel card) async {
    final lockedCount = (_cards ?? []).where((c) => c.status == 'locked').length;
    final result = await showDialog(
      context: context,
      barrierDismissible: true,
      builder: (_) => ScratchGiftDialog(card: card, hasMore: lockedCount > 1),
    );
    if (!mounted) return;
    await _load();
    // Scratch Again: open the next locked card.
    if (result == 'again' && mounted) {
      final locked = (_cards ?? []).where((c) => c.status == 'locked').toList();
      if (locked.isNotEmpty) _openPlay(locked.first);
    }
  }

  @override
  Widget build(BuildContext context) {
    final cards = _cards;
    final lockedCount = (cards ?? []).where((c) => c.status == 'locked').length;
    return Scaffold(
      appBar: AppBar(title: const Text('Scratch & Win')),
      body: cards == null
          ? const Center(child: CircularProgressIndicator(color: AppColors.coral))
          : RefreshIndicator(
        color: AppColors.coral,
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (lockedCount > 0)
              Container(
                margin: const EdgeInsets.only(bottom: 14),
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                decoration: BoxDecoration(
                  color: _kOrangeB.withValues(alpha: 0.10),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: _kOrangeB.withValues(alpha: 0.35)),
                ),
                child: Row(
                  children: [
                    const Text('🎁', style: TextStyle(fontSize: 20)),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        'You have $lockedCount scratch card${lockedCount == 1 ? '' : 's'} waiting!',
                        style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w800,
                            color: AppColors.navy),
                      ),
                    ),
                  ],
                ),
              ),
            if (cards.isNotEmpty || _coupons.isNotEmpty)
              const Padding(
                padding: EdgeInsets.only(bottom: 10),
                child: Text('My rewards',
                    style: TextStyle(
                        fontSize: 18, fontWeight: FontWeight.w800, color: AppColors.navy)),
              ),
            if (cards.isEmpty && _coupons.isEmpty)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 40),
                child: Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text('🎁', style: TextStyle(fontSize: 54)),
                      SizedBox(height: 10),
                      Text('No rewards yet',
                          style: TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w800,
                              color: AppColors.navy)),
                      SizedBox(height: 4),
                      Text('Pay an order to win one.',
                          style: TextStyle(color: AppColors.subtle)),
                    ],
                  ),
                ),
              ),
            _RewardsGrid(
              cards: cards,
              coupons: _coupons,
              onPlayCard: _openPlay,
              onShowCode: _showCode,
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _showCode(_RewardEntry entry) {
    final navigator = Navigator.of(context);
    final messenger = ScaffoldMessenger.of(context);
    return showDialog(
      context: context,
      builder: (_) => Dialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(22, 26, 22, 18),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 76,
                height: 76,
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [_kOrangeA, _kOrangeC],
                  ),
                  shape: BoxShape.circle,
                  boxShadow: [
                    BoxShadow(
                        color: _kOrangeB.withValues(alpha: 0.4),
                        blurRadius: 16,
                        offset: const Offset(0, 6)),
                  ],
                ),
                alignment: Alignment.center,
                child: Icon(
                  entry.kind == 'meal' ? Icons.fastfood_outlined : Icons.delivery_dining_outlined,
                  color: Colors.white,
                  size: 36,
                ),
              ),
              const SizedBox(height: 14),
              Text(
                entry.kind == 'meal' ? '₹200 Food Coupon' : 'Free Delivery Coupon',
                style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w900, color: AppColors.navy),
              ),
              if ((entry.storeName ?? '').isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 2),
                  child: Text(entry.storeName!,
                      style: const TextStyle(color: AppColors.subtle, fontSize: 13)),
                ),
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
                decoration: BoxDecoration(
                  color: AppColors.mutedBg,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.cardBorder),
                ),
                child: Text(entry.code ?? '',
                    style: const TextStyle(
                        fontSize: 21,
                        fontWeight: FontWeight.w900,
                        color: AppColors.navy,
                        letterSpacing: 3)),
              ),
              const SizedBox(height: 18),
              SizedBox(
                width: double.infinity,
                height: 48,
                child: ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.coral,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  ),
                  icon: const Icon(Icons.copy, size: 16),
                  label: const Text('Copy Code', style: TextStyle(fontWeight: FontWeight.w800)),
                  onPressed: () async {
                    if ((entry.code ?? '').isNotEmpty) {
                      await Clipboard.setData(ClipboardData(text: entry.code!));
                    }
                    navigator.pop();
                    showAppToast(context, 'Code copied');
                  },
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _RewardEntry {
  final bool isCoupon;
  final String id;
  final String title;
  final String subtitle;
  final String? code;
  final String? kind;
  final String? storeName;
  final String status;
  final String? expiresAt;
  final double? amount;
  const _RewardEntry({
    required this.isCoupon,
    required this.id,
    required this.title,
    required this.subtitle,
    this.code,
    this.kind,
    this.storeName,
    required this.status,
    this.expiresAt,
    this.amount,
  });

  bool get actionable =>
      (!isCoupon && status == 'locked') || (isCoupon && status == 'unused');

  int get daysLeft {
    if (expiresAt == null || expiresAt!.isEmpty) return 0;
    final exp = DateTime.tryParse(expiresAt!);
    if (exp == null) return 0;
    final diff = exp.difference(DateTime.now()).inDays;
    return diff < 0 ? 0 : diff;
  }
}

/// One mixed grid. Locked cards + unused coupons first. Tap locked opens
/// the gift dialog. Tap coupon shows the code with copy.
class _RewardsGrid extends StatelessWidget {
  final List<ScratchCardModel> cards;
  final List<Map<String, dynamic>> coupons;
  final void Function(ScratchCardModel) onPlayCard;
  final void Function(_RewardEntry) onShowCode;
  const _RewardsGrid({
    required this.cards,
    required this.coupons,
    required this.onPlayCard,
    required this.onShowCode,
  });

  List<_RewardEntry> _entries() {
    final list = <_RewardEntry>[
      for (final c in cards)
        if (c.status == 'locked')
          _RewardEntry(
            isCoupon: false,
            id: c.id,
            title: 'Scratch',
            subtitle: c.expiresAt != null && c.expiresAt!.isNotEmpty
                ? '${_days(c.expiresAt)} days left'
                : 'Gift waiting',
            status: c.status,
            expiresAt: c.expiresAt,
          ),
      for (final c in coupons)
        _RewardEntry(
          isCoupon: true,
          id: c['code']?.toString() ?? '',
          title: c['kind'] == 'meal' ? '₹200 Coupon' : 'Free Delivery',
          subtitle: (c['store_name']?.toString() ?? '').isNotEmpty
              ? c['store_name']!.toString()
              : 'Tap for code',
          code: c['code']?.toString(),
          kind: c['kind']?.toString(),
          storeName: c['store_name']?.toString(),
          status: 'unused',
          expiresAt: null,
        ),
      for (final c in cards)
        if (c.status == 'scratched')
          _RewardEntry(
            isCoupon: false,
            id: c.id,
            title: c.amount != null ? '₹${c.amount!.toStringAsFixed(0)}' : 'Won',
            subtitle: 'Order ${c.orderId}',
            status: c.status,
            expiresAt: c.expiresAt,
            amount: c.amount,
          ),
      for (final c in cards)
        if (c.status != 'locked' && c.status != 'scratched')
          _RewardEntry(
            isCoupon: false,
            id: c.id,
            title: 'Expired',
            subtitle: 'Order ${c.orderId}',
            status: c.status,
            expiresAt: c.expiresAt,
          ),
    ];
    return list;
  }

  static int _days(String? iso) {
    if (iso == null || iso.isEmpty) return 0;
    final exp = DateTime.tryParse(iso);
    if (exp == null) return 0;
    final diff = exp.difference(DateTime.now()).inDays;
    return diff < 0 ? 0 : diff;
  }

  @override
  Widget build(BuildContext context) {
    final entries = _entries();
    if (entries.isEmpty) return const SizedBox();
    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 2,
        mainAxisSpacing: 12,
        crossAxisSpacing: 12,
        childAspectRatio: 0.95,
      ),
      itemCount: entries.length,
      itemBuilder: (_, i) {
        final e = entries[i];
        if (e.isCoupon) return _couponTile(context, e);
        if (e.status == 'locked') return _lockedTile(e);
        if (e.status == 'scratched') return _wonTile(e);
        return _expiredTile(e);
      },
    );
  }

  Widget _lockedTile(_RewardEntry e) {
    return GestureDetector(
      onTap: () => onPlayCard(cards.firstWhere((c) => c.id == e.id)),
      child: Container(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(20),
          gradient: const LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [_kOrangeA, _kOrangeB, _kOrangeC],
          ),
          boxShadow: [
            BoxShadow(
                color: _kOrangeB.withValues(alpha: 0.4),
                blurRadius: 14,
                offset: const Offset(0, 6)),
          ],
        ),
        child: Stack(
          children: [
            // Soft decorative circles
            Positioned(
              right: -24,
              top: -24,
              child: Container(
                width: 90,
                height: 90,
                decoration: BoxDecoration(
                    shape: BoxShape.circle, color: Colors.white.withValues(alpha: 0.12)),
              ),
            ),
            Positioned(
              left: -18,
              bottom: -18,
              child: Container(
                width: 70,
                height: 70,
                decoration: BoxDecoration(
                    shape: BoxShape.circle, color: Colors.white.withValues(alpha: 0.10)),
              ),
            ),
            Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 64,
                    height: 64,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: Colors.white.withValues(alpha: 0.22),
                    ),
                    alignment: Alignment.center,
                    child: const Text('🎁', style: TextStyle(fontSize: 34)),
                  ),
                  const SizedBox(height: 8),
                  const Text('Scratch & Win',
                      style: TextStyle(
                          fontSize: 14, fontWeight: FontWeight.w900, color: Colors.white)),
                  const SizedBox(height: 6),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.25),
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Text(e.subtitle,
                        style: const TextStyle(
                            fontSize: 11, fontWeight: FontWeight.w700, color: Colors.white)),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _wonTile(_RewardEntry e) {
    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(20),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFFFFF8E1), Color(0xFFFFEBB3)],
        ),
        border: Border.all(color: const Color(0xFFFFD36B)),
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const Text('🪙', style: TextStyle(fontSize: 38)),
          const SizedBox(height: 4),
          Text(e.title,
              style: const TextStyle(
                  fontSize: 22, fontWeight: FontWeight.w900, color: AppColors.navy)),
          const SizedBox(height: 2),
          const Text('COINS WON',
              style: TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w800,
                  color: _kOrangeC,
                  letterSpacing: 2.5)),
          const SizedBox(height: 6),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8),
            child: Text(e.subtitle,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 11, color: AppColors.subtle)),
          ),
        ],
      ),
    );
  }

  Widget _expiredTile(_RewardEntry e) {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.mutedBg,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Opacity(opacity: 0.5, child: const Text('⌛', style: TextStyle(fontSize: 38))),
          const SizedBox(height: 6),
          const Text('Expired',
              style: TextStyle(
                  fontSize: 15, fontWeight: FontWeight.w800, color: AppColors.subtle)),
          const SizedBox(height: 4),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8),
            child: Text(e.subtitle,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 11, color: AppColors.subtle)),
          ),
        ],
      ),
    );
  }

  Widget _couponTile(BuildContext context, _RewardEntry e) {
    return GestureDetector(
      onTap: () => onShowCode(e),
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: AppColors.cardBorder),
          boxShadow: const [
            BoxShadow(color: Color(0x14000000), blurRadius: 10, offset: Offset(0, 4)),
          ],
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                color: AppColors.coral.withValues(alpha: 0.12),
                shape: BoxShape.circle,
              ),
              child: Icon(
                e.kind == 'meal' ? Icons.fastfood_outlined : Icons.delivery_dining_outlined,
                color: AppColors.coral,
                size: 24,
              ),
            ),
            const SizedBox(height: 6),
            Text(e.kind == 'meal' ? '₹200 Coupon' : 'Free Delivery',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                    fontSize: 14, fontWeight: FontWeight.w900, color: AppColors.navy)),
            if ((e.storeName ?? '').isNotEmpty)
              Text(e.storeName!,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 11, color: AppColors.subtle)),
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(
                color: AppColors.mutedBg,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: AppColors.cardBorder),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Flexible(
                    child: Text(e.code ?? '',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                            color: AppColors.navy,
                            letterSpacing: 1)),
                  ),
                  GestureDetector(
                    onTap: () async {
                      if ((e.code ?? '').isNotEmpty) {
                        await Clipboard.setData(ClipboardData(text: e.code!));
                      }
                      if (context.mounted) {
                        showAppToast(context, 'Code copied');
                      }
                    },
                    child: const Padding(
                      padding: EdgeInsets.only(left: 6),
                      child: Icon(Icons.copy, size: 14, color: AppColors.coral),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────
// Gift dialog: foil card, rub to reveal, one burst of confetti on the win.
//
// Return values: false = closed, true = "View my rewards" (post-order),
// 'again' = scratch the next card.
// ─────────────────────────────────────────────────────────────────────────

class ScratchGiftDialog extends StatefulWidget {
  final ScratchCardModel card;
  final int seconds;
  final bool hasMore;
  const ScratchGiftDialog({
    super.key,
    required this.card,
    this.seconds = 0,
    this.hasMore = false,
  });

  @override
  State<ScratchGiftDialog> createState() => _ScratchGiftDialogState();
}

class _ScratchGiftDialogState extends State<ScratchGiftDialog>
    with TickerProviderStateMixin {
  static const _revealCells = 24; // of a 10x6 grid, then the gift opens

  final Set<int> _cleared = {};
  final List<Offset?> _points = [];
  bool _calling = false;
  double? _won;
  String? _wonKind;
  String? _wonCode;
  String? _error;
  bool _copied = false;
  Timer? _timer;
  int _left = 0;

  late final AnimationController _entry;
  late final Animation<double> _entryScale;
  late final Animation<double> _entryFade;
  // Foil sheen + finger hint while the card is untouched.
  late final AnimationController _shimmer;
  // Reward pop, ray spin and coin count-up after the reveal.
  late final AnimationController _pop;
  late final AnimationController _spin;
  late final AnimationController _count;

  bool get _revealed => _won != null || _wonKind != null;

  @override
  void initState() {
    super.initState();
    _entry = AnimationController(vsync: this, duration: const Duration(milliseconds: 450));
    _entryScale = CurvedAnimation(parent: _entry, curve: Curves.elasticOut);
    _entryFade = CurvedAnimation(parent: _entry, curve: const Interval(0, 0.4));
    _entry.forward();

    _shimmer = AnimationController(vsync: this, duration: const Duration(milliseconds: 2400))
      ..repeat();
    _pop = AnimationController(vsync: this, duration: const Duration(milliseconds: 750));
    _spin = AnimationController(vsync: this, duration: const Duration(seconds: 14));
    _count = AnimationController(vsync: this, duration: const Duration(milliseconds: 1500));

    // NOTE: prize loads on first rub dot, never on open.
    // Opening alone must not consume the card.
    if (widget.seconds > 0) {
      _left = widget.seconds;
      _timer = Timer.periodic(const Duration(seconds: 1), (_) {
        if (!mounted) return;
        if (_revealed) {
          _timer?.cancel();
          return;
        }
        if (_left <= 1) {
          _timer?.cancel();
          Navigator.of(context).pop(false);
          return;
        }
        setState(() => _left--);
      });
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    _entry.dispose();
    _shimmer.dispose();
    _pop.dispose();
    _spin.dispose();
    _count.dispose();
    _rubPlayer.dispose();
    _winPlayer.dispose();
    super.dispose();
  }

  // ── Scratching ────────────────────────────────────────────────────────

  void _strokeBreak() {
    if (_revealed || _calling) return;
    if (_points.isNotEmpty && _points.last != null) _points.add(null);
  }

  void _addPoint(Offset point, Size size) {
    if (_revealed || _calling) return;
    // 10x6 grid. Past the threshold the gift opens.
    final gx = ((point.dx / size.width) * 10).floor().clamp(0, 9);
    final gy = ((point.dy / size.height) * 6).floor().clamp(0, 5);
    setState(() {
      _cleared.add(gy * 10 + gx);
      _points.add(point);
    });
    _rubSound();
    // First dot fetches the prize so it cuts through live.
    if (_peek == null && !_peeking) _fetchPeek();
    if (_cleared.length >= _revealCells) _finishRub();
  }

  DateTime _lastRub = DateTime.fromMillisecondsSinceEpoch(0);
  final _rubPlayer = AudioPlayer();
  final _winPlayer = AudioPlayer();

  Future<void> _rubSound() async {
    final now = DateTime.now();
    if (now.difference(_lastRub).inMilliseconds < 220) return;
    _lastRub = now;
    HapticFeedback.selectionClick();
    try {
      await _rubPlayer.play(AssetSource('sounds/scratch.wav'), volume: 0.5);
    } catch (_) {}
  }

  Future<void> _winSound() async {
    try {
      await _winPlayer.play(AssetSource('sounds/win.wav'));
    } catch (_) {}
  }

  Map? _peek;
  bool _peeking = false;

  Future<void> _fetchPeek() async {
    _peeking = true;
    try {
      final res = await sl<ApiClient>()
          .post('/customer/scratch-cards/${widget.card.id}/scratch');
      if (!mounted) return;
      setState(() => _peek = res as Map);
    } catch (_) {
      // Reveal retries at the finish line.
    } finally {
      _peeking = false;
    }
  }

  void _finishRub() {
    if (_revealed || _calling) return;
    if (_peek != null) {
      _applyWin(_peek!);
      return;
    }
    _reveal();
  }

  /// The single place where the celebration starts: sound, haptic,
  /// reward pop and ONE confetti burst.
  void _applyWin(Map map) {
    _timer?.cancel();
    _shimmer.stop();
    _winSound();
    HapticFeedback.heavyImpact();
    if ((map['reward']?.toString() ?? 'coins') != 'coins') {
      setState(() {
        _wonKind = map['reward']?.toString();
        _wonCode = map['coupon_code']?.toString();
        _calling = false;
      });
    } else {
      setState(() {
        _won = ((map['amount'] as num?)?.toDouble() ?? 0);
        _calling = false;
      });
    }
    _pop.forward(from: 0);
    _spin.repeat();
    _count.forward(from: 0);
    _burstConfetti();
  }

  void _burstConfetti() {
    final overlay = Overlay.of(context, rootOverlay: true);
    late OverlayEntry entry;
    entry = OverlayEntry(builder: (_) => _FullscreenConfetti(onDone: () => entry.remove()));
    overlay.insert(entry);
  }

  Future<void> _reveal() async {
    if (_calling || _revealed) return;
    setState(() => _calling = true);
    try {
      final res = await sl<ApiClient>().post('/customer/scratch-cards/${widget.card.id}/scratch');
      final map = res as Map;
      if (!mounted) return;
      _applyWin(map);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = _errMsg(e);
        _calling = false;
        _cleared.clear();
        _points.clear();
      });
    }
  }

  Future<void> _copyCode() async {
    if ((_wonCode ?? '').isEmpty) return;
    await Clipboard.setData(ClipboardData(text: _wonCode!));
    if (!mounted) return;
    setState(() => _copied = true);
    Future.delayed(const Duration(seconds: 2), () {
      if (mounted) setState(() => _copied = false);
    });
  }

  // ── Build ─────────────────────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    return FadeTransition(
      opacity: _entryFade,
      child: ScaleTransition(
        scale: _entryScale,
        child: Dialog(
          backgroundColor: Colors.transparent,
          elevation: 0,
          insetPadding: const EdgeInsets.symmetric(horizontal: 22, vertical: 24),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(28),
            child: Container(
              color: AppColors.white,
              child: SingleChildScrollView(
                child: _revealed ? _winView() : _giftView(),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _closeButton() => InkWell(
    onTap: () => Navigator.of(context).pop(false),
    customBorder: const CircleBorder(),
    child: Container(
      width: 36,
      height: 36,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: Colors.white.withValues(alpha: 0.22),
      ),
      child: const Icon(Icons.close, color: Colors.white, size: 20),
    ),
  );

  Widget _timerPill() => Container(
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
    decoration: BoxDecoration(
      color: Colors.white.withValues(alpha: 0.22),
      borderRadius: BorderRadius.circular(20),
    ),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        const Icon(Icons.timer_outlined, size: 14, color: Colors.white),
        const SizedBox(width: 4),
        Text('$_left s',
            style: const TextStyle(
                color: Colors.white, fontWeight: FontWeight.w800, fontSize: 13)),
      ],
    ),
  );

  // ── Before the reveal ────────────────────────────────────────────────

  Widget _giftView() {
    final progress = (_cleared.length / _revealCells).clamp(0.0, 1.0);
    final started = _points.isNotEmpty;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        // Header
        Container(
          width: double.infinity,
          padding: const EdgeInsets.fromLTRB(16, 12, 12, 18),
          decoration: const BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [_kOrangeB, _kOrangeC],
            ),
          ),
          child: Column(
            children: [
              Row(
                children: [
                  if (widget.seconds > 0) _timerPill(),
                  const Spacer(),
                  _closeButton(),
                ],
              ),
              const SizedBox(height: 4),
              const Text('Scratch & Win',
                  style: TextStyle(
                      fontSize: 26,
                      fontWeight: FontWeight.w900,
                      color: Colors.white,
                      letterSpacing: 0.5)),
              const SizedBox(height: 2),
              const Text('Rub the card to reveal your reward',
                  style: TextStyle(fontSize: 13, color: Colors.white70)),
            ],
          ),
        ),
        // Card
        Padding(
          padding: const EdgeInsets.fromLTRB(18, 18, 18, 18),
          child: Column(
            children: [
              LayoutBuilder(
                builder: (context, constraints) {
                  final size = Size(constraints.maxWidth, 230);
                  return GestureDetector(
                    onPanStart: (d) {
                      _strokeBreak();
                      _addPoint(d.localPosition, size);
                    },
                    onPanUpdate: (d) => _addPoint(d.localPosition, size),
                    child: Container(
                      width: size.width,
                      height: size.height,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(22),
                        boxShadow: [
                          BoxShadow(
                              color: _kOrangeB.withValues(alpha: 0.35),
                              blurRadius: 18,
                              offset: const Offset(0, 8)),
                        ],
                      ),
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(22),
                        child: Stack(
                          fit: StackFit.expand,
                          children: [
                            _underlay(),
                            AnimatedBuilder(
                              animation: _shimmer,
                              builder: (_, __) => CustomPaint(
                                painter: _ScratchPainter(
                                  points: List.of(_points),
                                  shimmer: started ? -1 : _shimmer.value,
                                ),
                                size: Size.infinite,
                              ),
                            ),
                            if (!started && !_calling)
                              IgnorePointer(
                                child: AnimatedBuilder(
                                  animation: _shimmer,
                                  builder: (_, __) {
                                    final t = _shimmer.value * 2 * math.pi;
                                    return Align(
                                      alignment: Alignment(
                                          -0.45 + 0.5 * math.sin(t), 0.55 + 0.08 * math.cos(t)),
                                      child: Icon(Icons.touch_app,
                                          size: 46,
                                          color: Colors.white.withValues(alpha: 0.9),
                                          shadows: const [
                                            Shadow(color: Colors.black26, blurRadius: 8)
                                          ]),
                                    );
                                  },
                                ),
                              ),
                            if (_calling)
                              const Center(
                                  child: CircularProgressIndicator(color: Colors.white)),
                          ],
                        ),
                      ),
                    ),
                  );
                },
              ),
              const SizedBox(height: 16),
              ClipRRect(
                borderRadius: BorderRadius.circular(6),
                child: LinearProgressIndicator(
                  value: progress,
                  minHeight: 7,
                  backgroundColor: AppColors.mutedBg,
                  valueColor: const AlwaysStoppedAnimation(_kOrangeB),
                ),
              ),
              const SizedBox(height: 8),
              Text(
                started ? 'Keep scratching…' : 'Use your finger to scratch the card',
                style: const TextStyle(
                    fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.subtle),
              ),
              if (_error != null) ...[
                const SizedBox(height: 10),
                Text(_error!,
                    textAlign: TextAlign.center,
                    style: const TextStyle(color: AppColors.danger, fontSize: 13)),
              ],
            ],
          ),
        ),
      ],
    );
  }

  /// Final prize under the cover from dot one. Rub cuts through to it.
  Widget _underlay() {
    final p = _peek;
    return Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0xFFFFFBF2), Color(0xFFFFEFD6)],
        ),
      ),
      child: p == null
          ? const SizedBox.expand()
          : Center(child: _rewardChip(p)),
    );
  }

  Widget _rewardChip(Map p) {
    final isCoupon = (p['reward']?.toString() ?? 'coins') != 'coins';
    final kind = p['reward']?.toString();
    final code = p['coupon_code']?.toString() ?? '';
    final amount = ((p['amount'] as num?)?.toDouble() ?? 0).toStringAsFixed(0);
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        const Text('YOU WON',
            style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w900,
                color: _kOrangeC,
                letterSpacing: 4)),
        const SizedBox(height: 10),
        if (isCoupon) ...[
          Text(kind == 'meal' ? '₹200 Food Coupon' : 'Free Delivery Coupon',
              textAlign: TextAlign.center,
              style: const TextStyle(
                  fontSize: 19, fontWeight: FontWeight.w900, color: AppColors.navy)),
          const SizedBox(height: 8),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
            decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: AppColors.cardBorder)),
            child: Text(code,
                style: const TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w900,
                    color: AppColors.navy,
                    letterSpacing: 2)),
          ),
        ] else
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 12),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [_kGold, _kOrangeB],
              ),
              borderRadius: BorderRadius.circular(18),
              boxShadow: const [
                BoxShadow(color: Color(0x40F7851A), blurRadius: 14, offset: Offset(0, 6)),
              ],
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text('🪙', style: TextStyle(fontSize: 30)),
                const SizedBox(width: 8),
                Text('₹$amount',
                    style: const TextStyle(
                        fontSize: 28, fontWeight: FontWeight.w900, color: Colors.white)),
              ],
            ),
          ),
      ],
    );
  }

  // ── After the reveal ─────────────────────────────────────────────────

  Widget _winView() {
    final isCoupon = _wonKind != null;
    final primaryLabel = widget.seconds > 0
        ? 'View my rewards'
        : widget.hasMore
        ? 'Scratch another'
        : 'Done';
    final Object primaryResult =
    widget.seconds > 0 ? true : (widget.hasMore ? 'again' : false);
    final showSecondary = widget.seconds > 0 || widget.hasMore;

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        // Sunburst header with the emblem
        SizedBox(
          height: 200,
          width: double.infinity,
          child: Stack(
            alignment: Alignment.center,
            children: [
              Container(
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [_kOrangeB, _kOrangeC],
                  ),
                ),
              ),
              Positioned.fill(
                child: AnimatedBuilder(
                  animation: _spin,
                  builder: (_, __) => CustomPaint(painter: _RaysPainter(t: _spin.value)),
                ),
              ),
              ScaleTransition(
                scale: CurvedAnimation(parent: _pop, curve: Curves.elasticOut),
                child: Container(
                  width: 112,
                  height: 112,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: Colors.white,
                    border: Border.all(color: _kGold, width: 5),
                    boxShadow: [
                      BoxShadow(
                          color: _kGold.withValues(alpha: 0.7),
                          blurRadius: 32,
                          spreadRadius: 2),
                    ],
                  ),
                  alignment: Alignment.center,
                  child: isCoupon
                      ? Icon(
                      _wonKind == 'meal'
                          ? Icons.fastfood_outlined
                          : Icons.delivery_dining_outlined,
                      size: 52,
                      color: _kOrangeC)
                      : const Text('🪙', style: TextStyle(fontSize: 58)),
                ),
              ),
              Positioned(top: 12, right: 12, child: _closeButton()),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(22, 18, 22, 20),
          child: Column(
            children: [
              const Text('You Won!',
                  style: TextStyle(
                      fontSize: 30,
                      fontWeight: FontWeight.w900,
                      color: AppColors.navy,
                      letterSpacing: 0.5)),
              const SizedBox(height: 8),
              if (isCoupon) ...[
                Text(_wonKind == 'meal' ? '₹200 Food Coupon' : 'Free Delivery Coupon',
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                        fontSize: 20, fontWeight: FontWeight.w800, color: AppColors.coral)),
                const SizedBox(height: 12),
                GestureDetector(
                  onTap: _copyCode,
                  child: Container(
                    padding: const EdgeInsets.fromLTRB(18, 10, 12, 10),
                    decoration: BoxDecoration(
                      color: AppColors.mutedBg,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: AppColors.cardBorder),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(_wonCode ?? '',
                            style: const TextStyle(
                                fontSize: 20,
                                fontWeight: FontWeight.w900,
                                color: AppColors.navy,
                                letterSpacing: 2)),
                        const SizedBox(width: 10),
                        Icon(_copied ? Icons.check_circle : Icons.copy,
                            size: 18,
                            color: _copied ? AppColors.success : AppColors.coral),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                Text(_copied ? 'Code copied!' : 'Tap the code to copy it',
                    style: TextStyle(
                        fontSize: 12,
                        color: _copied ? AppColors.success : AppColors.subtle,
                        fontWeight: FontWeight.w600)),
                const SizedBox(height: 4),
                const Text('Show it at the hotel or use it at app checkout.',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: AppColors.subtle, fontSize: 13)),
              ] else ...[
                AnimatedBuilder(
                  animation: _count,
                  builder: (_, __) {
                    final target = (_won ?? 0);
                    final shown =
                    (target * Curves.easeOut.transform(_count.value)).round();
                    return Text('₹$shown',
                        style: const TextStyle(
                            fontSize: 44,
                            fontWeight: FontWeight.w900,
                            color: AppColors.coral,
                            letterSpacing: 0.5));
                  },
                ),
                const Text('COINS ADDED TO YOUR WALLET',
                    style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                        color: AppColors.subtle,
                        letterSpacing: 2)),
                const SizedBox(height: 6),
                const Text('Use them on your next order.',
                    style: TextStyle(color: AppColors.subtle, fontSize: 13)),
              ],
              const SizedBox(height: 20),
              SizedBox(
                width: double.infinity,
                height: 50,
                child: ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.coral,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  ),
                  onPressed: () => Navigator.of(context).pop(primaryResult),
                  child: Text(primaryLabel,
                      style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                ),
              ),
              if (showSecondary)
                TextButton(
                  onPressed: () => Navigator.of(context).pop(false),
                  child: const Text('Close',
                      style: TextStyle(
                          color: AppColors.subtle, fontWeight: FontWeight.w700)),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

/// Rotating light rays behind the reward emblem.
class _RaysPainter extends CustomPainter {
  final double t;
  _RaysPainter({required this.t});

  @override
  void paint(Canvas canvas, Size size) {
    final c = Offset(size.width / 2, size.height / 2);
    final paint = Paint()..color = Colors.white.withValues(alpha: 0.15);
    const n = 12;
    final len = size.width;
    for (var i = 0; i < n; i++) {
      final a = t * 2 * math.pi + i * 2 * math.pi / n;
      const w = math.pi / n * 0.55;
      final path = Path()
        ..moveTo(c.dx, c.dy)
        ..lineTo(c.dx + len * math.cos(a - w), c.dy + len * math.sin(a - w))
        ..lineTo(c.dx + len * math.cos(a + w), c.dy + len * math.sin(a + w))
        ..close();
      canvas.drawPath(path, paint);
    }
  }

  @override
  bool shouldRepaint(_RaysPainter old) => old.t != t;
}

/// One full-screen popper: pieces shoot bottom to top. Fired once, on the win.
class _FullscreenConfetti extends StatefulWidget {
  final VoidCallback onDone;
  const _FullscreenConfetti({required this.onDone});

  @override
  State<_FullscreenConfetti> createState() => _FullscreenConfettiState();
}

class _FullscreenConfettiState extends State<_FullscreenConfetti>
    with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(vsync: this, duration: const Duration(milliseconds: 2800))
      ..forward().then((_) => widget.onDone());
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: AnimatedBuilder(
        animation: _ctrl,
        builder: (_, __) => CustomPaint(
          size: MediaQuery.of(context).size,
          painter: _BottomUpConfetti(progress: _ctrl.value),
        ),
      ),
    );
  }
}

/// Birthday popper: pieces shoot bottom to top across the full screen.
class _BottomUpConfetti extends CustomPainter {
  final double progress;
  _BottomUpConfetti({required this.progress});

  static const _colors = [
    Color(0xFFFF6B5B),
    Color(0xFFFFD93D),
    Color(0xFF1FA64B),
    Color(0xFF4D96FF),
    Color(0xFF9B5DE5),
    Color(0xFFFF8C42),
  ];

  @override
  void paint(Canvas canvas, Size size) {
    if (progress <= 0) return;
    final rand = _PseudoRand(21);
    for (var i = 0; i < 140; i++) {
      final originX = rand.next() * size.width;
      final power = 0.5 + rand.next() * 0.5;
      final rise = progress * (size.height * 1.1) * power;
      final drift = (rand.next() - 0.5) * 160 * progress;
      // Pop fast, hang, fall back.
      final up = (progress * 2.2).clamp(0.0, 1.0);
      final down = ((progress - 0.45) * 1.8).clamp(0.0, 1.0);
      final y = size.height + 20 - rise * up + down * down * size.height * 0.55;
      final x = originX + drift;
      if (y > size.height + 24) continue;
      final paint = Paint()
        ..color = _colors[i % _colors.length]
            .withValues(alpha: (1 - progress * 0.7).clamp(0.0, 1.0));
      canvas.save();
      canvas.translate(x, y);
      canvas.rotate(progress * 9 + i * 1.7);
      final w = 3 + rand.next() * 4;
      canvas.drawRRect(
          RRect.fromLTRBR(-w, -w / 2.5, w, w / 2.5, const Radius.circular(1)), paint);
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(_BottomUpConfetti old) => old.progress != progress;
}

class _PseudoRand {
  int _s;
  _PseudoRand(this._s);
  double next() {
    _s = (_s * 1103515245 + 12345) & 0x7fffffff;
    return _s / 0x7fffffff;
  }
}

/// Metallic foil cover. Rubbed areas are cleared to show the prize beneath.
/// shimmer: 0..1 moves a light sheen across; negative turns it off.
class _ScratchPainter extends CustomPainter {
  final List<Offset?> points;
  final double shimmer;
  _ScratchPainter({required this.points, required this.shimmer});

  void _drawText(Canvas canvas, String text, double fontSize, FontWeight weight,
      Color color, Offset center,
      {double letterSpacing = 0}) {
    final tp = TextPainter(
      text: TextSpan(
          text: text,
          style: TextStyle(
              fontSize: fontSize,
              fontWeight: weight,
              color: color,
              letterSpacing: letterSpacing)),
      textDirection: TextDirection.ltr,
    )..layout();
    tp.paint(canvas, Offset(center.dx - tp.width / 2, center.dy - tp.height / 2));
  }

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    canvas.saveLayer(rect, Paint());

    // Foil base
    canvas.drawRect(
      rect,
      Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [_kOrangeA, _kOrangeB, _kOrangeC, _kOrangeA],
          stops: [0, 0.35, 0.7, 1],
        ).createShader(rect),
    );

    // Fine diagonal stripes
    final stripe = Paint()
      ..color = Colors.white.withValues(alpha: 0.07)
      ..strokeWidth = 10;
    for (double x = -size.height; x < size.width; x += 28) {
      canvas.drawLine(Offset(x, size.height), Offset(x + size.height, 0), stripe);
    }

    // Sparkles
    final rand = _PseudoRand(5);
    for (var i = 0; i < 16; i++) {
      final p = Offset(rand.next() * size.width, rand.next() * size.height);
      final s = 10 + rand.next() * 12;
      _drawText(canvas, '✦', s, FontWeight.w400,
          Colors.white.withValues(alpha: 0.18 + rand.next() * 0.2), p);
    }

    // Cover art. Lives in the paint, rubs off with it.
    _drawText(canvas, '🎁', 62, FontWeight.w800, Colors.white,
        Offset(size.width / 2, size.height / 2 - 26));
    _drawText(canvas, 'SCRATCH & WIN', 18, FontWeight.w900, Colors.white,
        Offset(size.width / 2, size.height / 2 + 36),
        letterSpacing: 2);

    // Moving sheen
    if (shimmer >= 0) {
      final x = -80 + shimmer * (size.width + 160);
      final path = Path()
        ..moveTo(x, 0)
        ..lineTo(x + 56, 0)
        ..lineTo(x + 26, size.height)
        ..lineTo(x - 30, size.height)
        ..close();
      canvas.drawPath(path, Paint()..color = Colors.white.withValues(alpha: 0.22));
    }

    // Rub-off
    final clear = Paint()
      ..blendMode = BlendMode.clear
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round
      ..strokeWidth = 36;
    final dot = Paint()..blendMode = BlendMode.clear;
    for (var i = 0; i < points.length; i++) {
      final a = points[i];
      if (a == null) continue;
      canvas.drawCircle(a, 18, dot);
      if (i + 1 < points.length) {
        final b = points[i + 1];
        if (b != null) canvas.drawLine(a, b, clear);
      }
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_ScratchPainter old) =>
      old.points.length != points.length || old.shimmer != shimmer;
}