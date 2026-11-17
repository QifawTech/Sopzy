import 'package:flutter/material.dart';

import '../../core/di/injection.dart';
import '../../core/error/failures.dart';
import '../../core/theme/app_theme.dart';
import '../../data/datasources/api_client.dart';

String _errMsg(Object e) =>
    e is Failure ? e.message : e.toString().replaceFirst('Exception: ', '');

String _money(double value) {
  final fixed = value.toStringAsFixed(2);
  return fixed.endsWith('.00') ? fixed.substring(0, fixed.length - 3) : fixed;
}

String _date(String? iso) {
  if (iso == null || iso.isEmpty) return '';
  final dt = DateTime.tryParse(iso)?.toLocal();
  if (dt == null) return '';
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  final h = dt.hour % 12 == 0 ? 12 : dt.hour % 12;
  final ap = dt.hour < 12 ? 'AM' : 'PM';
  return '${dt.day} ${months[dt.month - 1]}, $h:${dt.minute.toString().padLeft(2, '0')} $ap';
}

class WalletTxnModel {
  final String kind;
  final double amount;
  final String? orderId;
  final String? createdAt;
  final String? expiresAt;

  WalletTxnModel({
    required this.kind,
    required this.amount,
    this.orderId,
    this.createdAt,
    this.expiresAt,
  });

  factory WalletTxnModel.fromJson(Map<String, dynamic> json) => WalletTxnModel(
    kind: json['kind']?.toString() ?? '',
    amount: (json['amount'] as num?)?.toDouble() ?? 0,
    orderId: json['order_id']?.toString(),
    createdAt: json['created_at']?.toString(),
    expiresAt: json['expires_at']?.toString(),
  );

  bool get isCredit => kind == 'credit' || kind == 'refund_in';

  String get title {
    switch (kind) {
      case 'credit':
        return 'Cashback earned';
      case 'refund_in':
        return 'Refund credited';
      case 'debit':
        return 'Used on order';
      case 'expire':
        return 'Expired';
      default:
        return 'Wallet update';
    }
  }

  IconData get icon {
    switch (kind) {
      case 'credit':
        return Icons.card_giftcard_outlined;
      case 'refund_in':
        return Icons.replay_outlined;
      case 'debit':
        return Icons.shopping_bag_outlined;
      case 'expire':
        return Icons.timer_off_outlined;
      default:
        return Icons.account_balance_wallet_outlined;
    }
  }
}

class WalletScreen extends StatefulWidget {
  const WalletScreen({super.key});

  @override
  State<WalletScreen> createState() => _WalletScreenState();
}

class _WalletScreenState extends State<WalletScreen> {
  double _balance = 0;
  List<WalletTxnModel> _txns = const [];
  bool _loading = true;
  String? _error;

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
      await sl<ApiClient>().init();
      final results = await Future.wait([
        sl<ApiClient>().get('/customer/wallet'),
        sl<ApiClient>().get('/customer/wallet/txns'),
      ]);
      if (!mounted) return;
      final wallet = results[0] as Map;
      final rows = (results[1] as List?) ?? const [];
      setState(() {
        _balance = (wallet['balance'] as num?)?.toDouble() ?? 0;
        _txns = rows
            .map((e) => WalletTxnModel.fromJson(e as Map<String, dynamic>))
            .toList();
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = _errMsg(e);
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('My Wallet')),
      body: _loading
          ? const Center(
              child: CircularProgressIndicator(color: AppColors.coral),
            )
          : _error != null
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(_error!, textAlign: TextAlign.center),
                    const SizedBox(height: 12),
                    ElevatedButton(
                      onPressed: _load,
                      child: const Text('Retry'),
                    ),
                  ],
                ),
              ),
            )
          : RefreshIndicator(
              color: AppColors.coral,
              onRefresh: _load,
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  _balanceCard(),
                  const SizedBox(height: 20),
                  const Text(
                    'Transactions',
                    style: TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.w800,
                      color: AppColors.navy,
                    ),
                  ),
                  const SizedBox(height: 10),
                  if (_txns.isEmpty)
                    const _EmptyTxns()
                  else
                    for (final txn in _txns) _txnTile(txn),
                ],
              ),
            ),
    );
  }

  Widget _balanceCard() {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(20),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            AppColors.navy,
            Color.lerp(AppColors.navy, AppColors.coral, 0.35)!,
          ],
        ),
        boxShadow: const [
          BoxShadow(
            color: Color(0x33000000),
            blurRadius: 16,
            offset: Offset(0, 6),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.15),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.account_balance_wallet_outlined,
                  color: Colors.white,
                ),
              ),
              const SizedBox(width: 12),
              const Text(
                'Sopzy Wallet',
                style: TextStyle(
                  color: Colors.white70,
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),
          Text(
            '₹${_money(_balance)}',
            style: const TextStyle(
              color: Colors.white,
              fontSize: 34,
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 4),
          const Text(
            'Use it on your next order',
            style: TextStyle(color: Colors.white70, fontSize: 12),
          ),
        ],
      ),
    );
  }

  Widget _txnTile(WalletTxnModel txn) {
    final credit = txn.isCredit;
    final expired = txn.kind == 'expire';
    final color = credit
        ? AppColors.success
        : expired
        ? AppColors.danger
        : AppColors.navy;
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Row(
        children: [
          Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(
              color: color.withValues(alpha: 0.1),
              shape: BoxShape.circle,
            ),
            child: Icon(txn.icon, color: color, size: 20),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  txn.title,
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: AppColors.navy,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  [
                    if ((txn.orderId ?? '').isNotEmpty) txn.orderId!,
                    if (_date(txn.createdAt).isNotEmpty) _date(txn.createdAt),
                  ].join(' · '),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 12, color: AppColors.subtle),
                ),
                if (credit && (txn.expiresAt ?? '').isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Text(
                      'Valid till ${_date(txn.expiresAt)}',
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.subtle,
                      ),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(width: 10),
          Text(
            '${credit ? '+' : '-'}₹${_money(txn.amount)}',
            style: TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w800,
              color: color,
            ),
          ),
        ],
      ),
    );
  }
}

class _EmptyTxns extends StatelessWidget {
  const _EmptyTxns();

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 44),
      child: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              Icons.receipt_long_outlined,
              size: 52,
              color: AppColors.subtle,
            ),
            const SizedBox(height: 12),
            const Text(
              'No transactions yet',
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w700,
                color: AppColors.navy,
              ),
            ),
            const SizedBox(height: 4),
            const Text(
              'Scratch a reward to add money here.',
              style: TextStyle(fontSize: 13, color: AppColors.subtle),
            ),
          ],
        ),
      ),
    );
  }
}
