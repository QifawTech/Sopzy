class RiderReferralEntry {
  final String id;
  final String referredName;
  final String status;
  final double amount;
  final int requiredDeliveries;
  final int completedDeliveries;
  final String? createdAt;
  final String? qualifiedAt;
  final String? paidAt;

  const RiderReferralEntry({
    required this.id,
    required this.referredName,
    required this.status,
    required this.amount,
    required this.requiredDeliveries,
    required this.completedDeliveries,
    this.createdAt,
    this.qualifiedAt,
    this.paidAt,
  });

  factory RiderReferralEntry.fromJson(Map<String, dynamic> json) =>
      RiderReferralEntry(
        id: json['id']?.toString() ?? '',
        referredName: json['referred_name']?.toString() ?? 'Rider',
        status: json['status']?.toString() ?? 'pending',
        amount: (json['amount'] as num?)?.toDouble() ?? 0,
        requiredDeliveries: (json['required_deliveries'] as num?)?.toInt() ?? 1,
        completedDeliveries: (json['completed_deliveries'] as num?)?.toInt() ?? 0,
        createdAt: json['created_at']?.toString(),
        qualifiedAt: json['qualified_at']?.toString(),
        paidAt: json['paid_at']?.toString(),
      );
}

class RiderReferralInfo {
  final String code;
  final String shareUrl;
  final double bonusAmount;
  final int requiredDeliveries;
  final int invited;
  final int qualified;
  final int paidCount;
  final double earnedAmount;
  final double pendingAmount;
  final double paidAmount;
  final List<RiderReferralEntry> referrals;

  const RiderReferralInfo({
    required this.code,
    required this.shareUrl,
    required this.bonusAmount,
    required this.requiredDeliveries,
    this.invited = 0,
    this.qualified = 0,
    this.paidCount = 0,
    this.earnedAmount = 0,
    this.pendingAmount = 0,
    this.paidAmount = 0,
    this.referrals = const [],
  });

  factory RiderReferralInfo.fromJson(Map<String, dynamic> json) =>
      RiderReferralInfo(
        code: json['code']?.toString() ?? '',
        shareUrl: json['share_url']?.toString() ?? '',
        bonusAmount: (json['bonus_amount'] as num?)?.toDouble() ?? 0,
        requiredDeliveries: (json['required_deliveries'] as num?)?.toInt() ?? 1,
        invited: (json['invited'] as num?)?.toInt() ?? 0,
        qualified: (json['qualified'] as num?)?.toInt() ?? 0,
        paidCount: (json['paid_count'] as num?)?.toInt() ?? 0,
        earnedAmount: (json['earned_amount'] as num?)?.toDouble() ?? 0,
        pendingAmount: (json['pending_amount'] as num?)?.toDouble() ?? 0,
        paidAmount: (json['paid_amount'] as num?)?.toDouble() ?? 0,
        referrals: ((json['referrals'] as List?) ?? [])
            .map((e) => RiderReferralEntry.fromJson(e as Map<String, dynamic>))
            .toList(),
      );
}
