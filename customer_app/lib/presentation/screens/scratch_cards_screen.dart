import 'dart:async';

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../core/di/injection.dart';
import '../../core/error/failures.dart';
import '../../core/theme/app_theme.dart';
import '../../data/datasources/api_client.dart';

String _errMsg(Object e) => e is Failure ? e.message : e.toString().replaceFirst('Exception: ', '');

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
  double _balance = 0;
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
      final wallet = await sl<ApiClient>().get('/customer/wallet');
      if (!mounted) return;
      setState(() => _balance = ((wallet as Map)['balance'] as num?)?.toDouble() ?? 0);
    } catch (_) {}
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
    final result = await showDialog(
      context: context,
      barrierDismissible: true,
      builder: (_) => ScratchGiftDialog(card: card),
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
                  Card(
                    color: AppColors.navy,
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Row(
                        children: [
                          const Icon(Icons.account_balance_wallet_outlined, color: Colors.white),
                          const SizedBox(width: 10),
                          const Text('Wallet balance',
                              style: TextStyle(color: Colors.white70, fontSize: 14)),
                          const Spacer(),
                          Text('Rs. ${_balance.toStringAsFixed(0)}',
                              style: const TextStyle(
                                  color: Colors.white, fontSize: 20, fontWeight: FontWeight.w800)),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  if (cards.isEmpty && _coupons.isEmpty)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 40),
                      child: Center(
                          child: Text('No rewards yet. Pay an order to win one.',
                              style: TextStyle(color: AppColors.subtle))),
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
    return showDialog(
      context: context,
      builder: (_) => Dialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 24, 20, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 72,
                height: 72,
                decoration: BoxDecoration(
                  color: AppColors.coral.withValues(alpha: 0.12),
                  shape: BoxShape.circle,
                ),
                alignment: Alignment.center,
                child: Icon(
                  entry.kind == 'meal' ? Icons.fastfood_outlined : Icons.delivery_dining_outlined,
                  color: AppColors.coral,
                  size: 36,
                ),
              ),
              const SizedBox(height: 12),
              Text(
                entry.kind == 'meal' ? 'Rs. 200 Food Coupon' : 'Free Delivery Coupon',
                style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: AppColors.navy),
              ),
              if ((entry.storeName ?? '').isNotEmpty)
                Text(entry.storeName!,
                    style: const TextStyle(color: AppColors.subtle, fontSize: 13)),
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                decoration: BoxDecoration(
                    color: AppColors.mutedBg, borderRadius: BorderRadius.circular(10)),
                child: Text(entry.code ?? '',
                    style: const TextStyle(
                        fontSize: 20, fontWeight: FontWeight.w800, color: AppColors.navy, letterSpacing: 2)),
              ),
              const SizedBox(height: 16),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.coral,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 12),
                  ),
                  icon: const Icon(Icons.copy, size: 16),
                  label: const Text('Copy Code'),
                  onPressed: () async {
                    if ((entry.code ?? '').isNotEmpty) {
                      await Clipboard.setData(ClipboardData(text: entry.code!));
                    }
                    navigator.pop();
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
          title: c['kind'] == 'meal' ? 'Rs. 200 Coupon' : 'Free Delivery',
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
            title: c.amount != null ? 'Rs. ${c.amount!.toStringAsFixed(0)}' : 'Won',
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
        mainAxisSpacing: 10,
        crossAxisSpacing: 10,
        childAspectRatio: 1.0,
      ),
      itemCount: entries.length,
      itemBuilder: (_, i) {
        final e = entries[i];
        if (e.isCoupon) return _couponTile(context, e);
        final dead = e.status == 'expired';
        final won = e.status == 'scratched';
        return GestureDetector(
          onTap: !e.actionable
              ? null
              : () {
                  final card =
                      cards.firstWhere((c) => c.id == e.id);
                  onPlayCard(card);
                },
          child: Container(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(16),
              gradient: e.actionable
                  ? const LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [Color(0xFFF7851A), Color(0xFFEF7102)],
                    )
                  : null,
              color: e.actionable
                  ? null
                  : dead
                      ? AppColors.mutedBg
                      : AppColors.success.withValues(alpha: 0.12),
              border: e.actionable
                  ? null
                  : Border.all(color: AppColors.cardBorder),
            ),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                if (won)
                  Container(
                    padding: const EdgeInsets.symmetric(
                        horizontal: 12, vertical: 7),
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                        colors: [
                          Color(0xFFFFD93D),
                          Color(0xFFF7851A)
                        ],
                      ),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Text('🪙',
                            style: TextStyle(fontSize: 20)),
                        const SizedBox(width: 6),
                        Text(
                          'Rs. ${e.amount?.toStringAsFixed(0) ?? ''}',
                          style: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w900,
                              color: Colors.white),
                        ),
                      ],
                    ),
                  )
                else
                  Text(
                    dead ? '⌛' : '🎁',
                    style: const TextStyle(
                      fontSize: 44,
                      fontWeight: FontWeight.w800,
                      color: AppColors.subtle,
                    ),
                  ),
                const SizedBox(height: 4),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  child: Text(
                    won
                        ? 'COINS'
                        : dead
                            ? 'Expired'
                            : 'Scratch',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontWeight: FontWeight.w800,
                      fontSize: won ? 10 : null,
                      letterSpacing: won ? 3 : null,
                      color: won
                          ? AppColors.coral
                          : e.actionable
                              ? Colors.white
                              : AppColors.navy,
                    ),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  child: Text(
                    e.subtitle,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 11,
                      color: e.actionable
                          ? Colors.white70
                          : AppColors.subtle,
                    ),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _couponTile(BuildContext context, _RewardEntry e) {
    return Container(
      padding: const EdgeInsets.all(8),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            e.kind == 'meal'
                ? Icons.fastfood_outlined
                : Icons.delivery_dining_outlined,
            color: AppColors.coral,
            size: 26,
          ),
          const SizedBox(height: 4),
          Text(
            e.kind == 'meal' ? 'Rs. 200 Coupon' : 'Free Delivery',
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w800,
                color: AppColors.navy),
          ),
          if ((e.storeName ?? '').isNotEmpty)
            Text(
              e.storeName!,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style:
                  const TextStyle(fontSize: 10, color: AppColors.subtle),
            ),
          const SizedBox(height: 4),
          Container(
            padding:
                const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
            decoration: BoxDecoration(
                color: AppColors.mutedBg,
                borderRadius: BorderRadius.circular(8)),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Flexible(
                  child: Text(e.code ?? '',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w800,
                          color: AppColors.navy,
                          letterSpacing: 1)),
                ),
                GestureDetector(
                  onTap: () async {
                    if ((e.code ?? '').isNotEmpty) {
                      await Clipboard.setData(
                          ClipboardData(text: e.code!));
                    }
                    if (context.mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                              content: Text('Code copied')));
                    }
                  },
                  child: const Padding(
                    padding: EdgeInsets.only(left: 6),
                    child: Icon(Icons.copy,
                        size: 14, color: AppColors.coral),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Full gift screen. Rub the gift box to reveal, then win splash.
/// One gift dialog for both entries. Post-order passes seconds for the
/// auto-close timer. Rewards list passes 0 for no timer. Same rub + win.
class ScratchGiftDialog extends StatefulWidget {
  final ScratchCardModel card;
  final int seconds;
  const ScratchGiftDialog({super.key, required this.card, this.seconds = 0});

  @override
  State<ScratchGiftDialog> createState() => _ScratchGiftDialogState();
}

class _ScratchGiftDialogState extends State<ScratchGiftDialog>
    with SingleTickerProviderStateMixin {
  final Set<int> _cleared = {};
  final List<Offset?> _points = [];
  bool _calling = false;
  double? _won;
  String? _wonKind;
  String? _wonCode;
  String? _error;
  Timer? _timer;
  int _left = 0;
  late final AnimationController _entry;
  late final Animation<double> _entryScale;
  late final Animation<double> _entryFade;

  @override
  void initState() {
    super.initState();
    _entry = AnimationController(
        vsync: this, duration: const Duration(milliseconds: 450));
    _entryScale = CurvedAnimation(parent: _entry, curve: Curves.elasticOut);
    _entryFade =
        CurvedAnimation(parent: _entry, curve: const Interval(0, 0.4));
    _entry.forward();
    // NOTE: prize loads on first rub dot, never on open.
    // Opening alone must not consume the card.
    // Party on arrival too, not only on win.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      _winSound();
      _burstConfetti();
    });
    if (widget.seconds > 0) {
      _left = widget.seconds;
      _timer = Timer.periodic(const Duration(seconds: 1), (_) {
        if (!mounted) return;
        if (_won != null || _wonKind != null) {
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
    _sfx.dispose();
    super.dispose();
  }

  void _addPoint(Offset point, Size size) {
    if (_won != null || _wonKind != null || _calling) return;
    // 10x6 grid. Past 40% cleared the gift opens.
    final gx = ((point.dx / size.width) * 10).floor().clamp(0, 9);
    final gy = ((point.dy / size.height) * 6).floor().clamp(0, 5);
    setState(() {
      _cleared.add(gy * 10 + gx);
      _points.add(point);
    });
    _rubSound();
    // First dot fetches the prize so it cuts through live.
    if (_peek == null && !_peeking) _fetchPeek();
    if (_cleared.length >= 24) _finishRub();
  }

  DateTime _lastRub = DateTime.fromMillisecondsSinceEpoch(0);
  final _sfx = AudioPlayer();

  Future<void> _rubSound() async {
    final now = DateTime.now();
    if (now.difference(_lastRub).inMilliseconds < 220) return;
    _lastRub = now;
    try {
      await _sfx.play(AssetSource('sounds/scratch.wav'), volume: 0.5);
    } catch (_) {}
  }

  Future<void> _winSound() async {
    try {
      await AudioPlayer().play(AssetSource('sounds/win.wav'));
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
    if (_won != null || _wonKind != null || _calling) return;
    if (_peek != null) {
      _applyWin(_peek!);
      return;
    }
    _reveal();
  }

  void _applyWin(Map map) {
    _timer?.cancel();
    _winSound();
    _burstConfetti();
    if ((map['reward']?.toString() ?? 'coins') != 'coins') {
      setState(() {
        _wonKind = map['reward']?.toString();
        _wonCode = map['coupon_code']?.toString();
        _calling = false;
      });
      return;
    }
    setState(() {
      _won = ((map['amount'] as num?)?.toDouble() ?? 0);
      _calling = false;
    });
  }

  void _burstConfetti() {
    final overlay = Overlay.of(context, rootOverlay: true);
    late OverlayEntry entry;
    entry = OverlayEntry(
        builder: (_) => _FullscreenConfetti(
            onDone: () => entry.remove()));
    overlay.insert(entry);
  }

  Future<void> _reveal() async {
    if (_calling || _won != null || _wonKind != null) return;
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

  @override
  Widget build(BuildContext context) {
    return FadeTransition(
      opacity: _entryFade,
      child: ScaleTransition(
        scale: _entryScale,
        child: Dialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              children: [
                if (widget.seconds > 0 && _won == null && _wonKind == null)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(
                        color: AppColors.coral.withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(20)),
                    child: Text('$_left s',
                        style: const TextStyle(
                            color: AppColors.coral, fontWeight: FontWeight.w800)),
                  ),
                const Spacer(),
                IconButton(
                  icon: const Icon(Icons.close, color: AppColors.subtle),
                  onPressed: () => Navigator.of(context).pop(false),
                ),
              ],
            ),
            if (_won != null || _wonKind != null) _winView() else _giftView(),
          ],
        ),
      ),
        ),
      ),
    );
  }

  /// Final prize under the cover from dot one. Rub cuts through to it.
  Widget _peekPreview() {
    final p = _peek;
    if (p == null || _won != null || _wonKind != null) {
      return const SizedBox();
    }
    final isCoupon = (p['reward']?.toString() ?? 'coins') != 'coins';
    final kind = p['reward']?.toString();
    final code = p['coupon_code']?.toString() ?? '';
    final amount = ((p['amount'] as num?)?.toDouble() ?? 0).toStringAsFixed(0);
    return Container(
        color: Colors.white,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Text('You Won!',
                style: TextStyle(
                    fontSize: 24,
                    fontWeight: FontWeight.w900,
                    color: AppColors.navy,
                    letterSpacing: 1)),
            const SizedBox(height: 8),
            if (isCoupon) ...[
              Text(
                  kind == 'meal'
                      ? 'Rs. 200 Food Coupon'
                      : 'Free Delivery Coupon',
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                      color: AppColors.coral)),
              const SizedBox(height: 6),
              Container(
                padding: const EdgeInsets.symmetric(
                    horizontal: 14, vertical: 8),
                decoration: BoxDecoration(
                    color: AppColors.mutedBg,
                    borderRadius: BorderRadius.circular(10)),
                child: Text(code,
                    style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w800,
                        color: AppColors.navy,
                        letterSpacing: 2)),
              ),
            ] else
              Container(
                padding: const EdgeInsets.symmetric(
                    horizontal: 20, vertical: 10),
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [Color(0xFFFFD93D), Color(0xFFF7851A)],
                  ),
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Text('🪙',
                        style: TextStyle(fontSize: 28)),
                    const SizedBox(width: 8),
                    Text('Rs. $amount',
                        style: const TextStyle(
                            fontSize: 24,
                            fontWeight: FontWeight.w900,
                            color: Colors.white)),
                  ],
                ),
              ),
          ],
        ),
    );
  }

  Widget _giftView() {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        LayoutBuilder(
          builder: (context, constraints) {
            final size = Size(constraints.maxWidth, 240);
            return GestureDetector(
              onPanUpdate: (d) => _addPoint(d.localPosition, size),
              child: SizedBox(
                width: size.width,
                height: size.height,
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(20),
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      Container(
                        decoration: const BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topLeft,
                            end: Alignment.bottomRight,
                            colors: [Color(0xFFF7851A), Color(0xFFEF7102)],
                          ),
                        ),
                        child: const SizedBox(),
                      ),
                      _peekPreview(),
                      ClipRRect(
                        borderRadius: BorderRadius.circular(20),
                        child: CustomPaint(
                          painter: _ScratchPainter(points: List.of(_points)),
                          size: Size.infinite,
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
        if (_error != null) ...[
          const SizedBox(height: 10),
          Text(_error!, style: const TextStyle(color: AppColors.danger, fontSize: 13)),
        ],
      ],
    );
  }

  Widget _winView() {
    return _WinCelebration(
      coins: _won,
      kind: _wonKind,
      code: _wonCode,
    );
  }
}

class _WinCelebration extends StatefulWidget {
  final double? coins;
  final String? kind;
  final String? code;
  const _WinCelebration({this.coins, this.kind, this.code});

  @override
  State<_WinCelebration> createState() => _WinCelebrationState();
}

class _WinCelebrationState extends State<_WinCelebration>
    with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl;
  late final Animation<int> _count;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(
        vsync: this, duration: const Duration(milliseconds: 2600))
      ..forward();
    final target = (widget.coins ?? 0).toInt();
    _count = IntTween(begin: 0, end: target).animate(
        CurvedAnimation(parent: _ctrl, curve: const Interval(0.15, 0.7, curve: Curves.easeOut)));
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _ctrl,
      builder: (_, __) => Stack(
        clipBehavior: Clip.none,
        children: [
          Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text('You Won!',
                  style: TextStyle(
                      fontSize: 30,
                      fontWeight: FontWeight.w900,
                      color: AppColors.navy,
                      letterSpacing: 1)),
              const SizedBox(height: 10),
              if (widget.kind != null) ...[
                Text(
                    widget.kind == 'meal'
                        ? 'Rs. 200 Food Coupon'
                        : 'Free Delivery Coupon',
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.w800,
                        color: AppColors.coral)),
                const SizedBox(height: 6),
                Container(
                  padding: const EdgeInsets.symmetric(
                      horizontal: 14, vertical: 8),
                  decoration: BoxDecoration(
                      color: AppColors.mutedBg,
                      borderRadius: BorderRadius.circular(10)),
                  child: Text(widget.code ?? '',
                      style: const TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w800,
                          color: AppColors.navy,
                          letterSpacing: 2)),
                ),
                const SizedBox(height: 6),
                const Text(
                    'Show this code at the hotel or use in app checkout.',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                        color: AppColors.subtle, fontSize: 13)),
              ] else ...[
                Container(
                  padding: const EdgeInsets.symmetric(
                      horizontal: 22, vertical: 12),
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [Color(0xFFFFD93D), Color(0xFFF7851A)],
                    ),
                    borderRadius: BorderRadius.circular(16),
                    boxShadow: const [
                      BoxShadow(
                          color: Color(0x40F7851A),
                          blurRadius: 16,
                          offset: Offset(0, 6)),
                    ],
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Text('🪙',
                          style: TextStyle(fontSize: 34)),
                      const SizedBox(width: 10),
                      Text('Rs. ${_count.value}',
                          style: const TextStyle(
                              fontSize: 30,
                              fontWeight: FontWeight.w900,
                              color: Colors.white,
                              letterSpacing: 0.5)),
                    ],
                  ),
                ),
                const SizedBox(height: 4),
                const Text('COINS',
                    style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w800,
                        color: AppColors.coral,
                        letterSpacing: 4)),
                const SizedBox(height: 6),
                const Text('Added to wallet. Use on your next order.',
                    style: TextStyle(
                        color: AppColors.subtle, fontSize: 13)),
              ],
              const SizedBox(height: 16),
            ],
          ),
          Positioned.fill(
            child: IgnorePointer(
              child: CustomPaint(
                painter: _ConfettiPainter(progress: _ctrl.value),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ConfettiPainter extends CustomPainter {
  final double progress;
  _ConfettiPainter({required this.progress});

  static const _colors = [
    Color(0xFFFF6B5B),
    Color(0xFFFFD93D),
    Color(0xFF1FA64B),
    Color(0xFF4D96FF),
    Color(0xFF9B5DE5),
  ];

  @override
  void paint(Canvas canvas, Size size) {
    if (progress <= 0) return;
    final rand = _PseudoRand(7);
    for (var i = 0; i < 60; i++) {
      final dx = (rand.next() - 0.5) * size.width * 1.4;
      final fall = progress * progress * (size.height + 60);
      final x = size.width / 2 + dx * (0.3 + progress * 0.7);
      final y = -20 + fall * (0.4 + rand.next() * 0.6) + rand.next() * 30;
      if (y > size.height + 20) continue;
      final paint = Paint()
        ..color = _colors[i % _colors.length]
            .withValues(alpha: (1 - progress).clamp(0.0, 1.0));
      canvas.save();
      canvas.translate(x, y);
      canvas.rotate(progress * 6 + i);
      canvas.drawRRect(
          RRect.fromLTRBR(-4, -2.5, 4, 2.5, const Radius.circular(1)),
          paint);
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(_ConfettiPainter old) =>
      old.progress != progress;
}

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
    _ctrl = AnimationController(
        vsync: this, duration: const Duration(milliseconds: 2800))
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
          RRect.fromLTRBR(-w, -w / 2.5, w, w / 2.5,
              const Radius.circular(1)),
          paint);
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(_BottomUpConfetti old) =>
      old.progress != progress;
}

class _PseudoRand {
  int _s;
  _PseudoRand(this._s);
  double next() {
    _s = (_s * 1103515245 + 12345) & 0x7fffffff;
    return _s / 0x7fffffff;
  }
}

class _ScratchPainter extends CustomPainter {
  final List<Offset?> points;
  _ScratchPainter({required this.points});

  void _drawText(Canvas canvas, Size size, String text, double fontSize,
      FontWeight weight, Color color, Offset center) {
    final tp = TextPainter(
      text: TextSpan(
          text: text,
          style: TextStyle(
              fontSize: fontSize, fontWeight: weight, color: color)),
      textDirection: TextDirection.ltr,
    )..layout();
    tp.paint(
        canvas, Offset(center.dx - tp.width / 2, center.dy - tp.height / 2));
  }

  @override
  void paint(Canvas canvas, Size size) {
    canvas.saveLayer(Rect.fromLTWH(0, 0, size.width, size.height),
        Paint()..color = const Color(0xFFEF7102));
    final bg = Paint()..color = const Color(0xFFEF7102);
    canvas.drawRect(Rect.fromLTWH(0, 0, size.width, size.height), bg);
    // Cover art. Lives in the paint, rubs off with it.
    _drawText(canvas, size, '🎁', 64, FontWeight.w800, Colors.white,
        Offset(size.width / 2, size.height / 2 - 24));
    _drawText(canvas, size, 'SCRATCH & WIN', 17, FontWeight.w900,
        Colors.white, Offset(size.width / 2, size.height / 2 + 34));
    final clear = Paint()
      ..blendMode = BlendMode.clear
      ..strokeCap = StrokeCap.round
      ..strokeWidth = 26;
    for (var i = 0; i < points.length - 1; i++) {
      final a = points[i];
      final b = points[i + 1];
      if (a == null || b == null) continue;
      canvas.drawLine(a, b, clear);
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_ScratchPainter old) => old.points.length != points.length;
}
