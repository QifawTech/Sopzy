import 'package:flutter/material.dart';

import '../../core/di/injection.dart';
import '../../core/error/failures.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/app_image.dart';
import '../../data/datasources/api_client.dart';
import '../../data/datasources/order_datasource.dart';
import '../../data/models/order_models.dart';

String _errMsg(Object e) =>
    e is Failure ? e.message : e.toString().replaceFirst('Exception: ', '');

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
  return '${dt.day} ${months[dt.month - 1]} ${dt.year}';
}

class MyRatingsScreen extends StatefulWidget {
  const MyRatingsScreen({super.key});

  @override
  State<MyRatingsScreen> createState() => _MyRatingsScreenState();
}

class _MyRatingsScreenState extends State<MyRatingsScreen> {
  List<CustomerOrderModel> _orders = const [];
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
      final orders = await sl<OrderRemoteDataSource>().myOrders();
      if (!mounted) return;
      setState(() {
        _orders = orders.where(_hasRating).toList();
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

  bool _hasRating(CustomerOrderModel order) {
    if (order.foodRating != null || order.deliveryRating != null) return true;
    return order.items.any((item) => item.rated && item.ratingStars != null);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('My Ratings & Reviews')),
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
          : _orders.isEmpty
          ? const _Empty()
          : RefreshIndicator(
              color: AppColors.coral,
              onRefresh: _load,
              child: ListView.builder(
                padding: const EdgeInsets.all(14),
                itemCount: _orders.length,
                itemBuilder: (context, index) =>
                    _RatingCard(order: _orders[index]),
              ),
            ),
    );
  }
}

class _RatingCard extends StatelessWidget {
  final CustomerOrderModel order;
  const _RatingCard({required this.order});

  @override
  Widget build(BuildContext context) {
    final ratedItems = order.items
        .where((item) => item.rated && item.ratingStars != null)
        .toList();
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(8),
                child: AppImage(
                  image: order.storeLogo,
                  width: 42,
                  height: 42,
                  fallbackIcon: Icons.storefront_outlined,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      order.storeName ?? order.orderId,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        color: AppColors.navy,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      [
                        if (_date(order.createdAt).isNotEmpty)
                          _date(order.createdAt),
                        order.orderId,
                      ].join(' · '),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.subtle,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          if (order.foodRating != null || order.deliveryRating != null) ...[
            const SizedBox(height: 12),
            if (order.foodRating != null)
              _RatingLine(label: 'Food', stars: order.foodRating!),
            if (order.deliveryRating != null)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: _RatingLine(
                  label: 'Delivery',
                  stars: order.deliveryRating!,
                ),
              ),
          ],
          if (ratedItems.isNotEmpty) ...[
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 10),
              child: Divider(height: 1, color: AppColors.cardBorder),
            ),
            const Text(
              'Dishes you rated',
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: AppColors.subtle,
              ),
            ),
            const SizedBox(height: 6),
            for (final item in ratedItems)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        item.itemName,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 13,
                          color: AppColors.navy,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    _Stars(stars: item.ratingStars!, size: 15),
                  ],
                ),
              ),
          ],
        ],
      ),
    );
  }
}

class _RatingLine extends StatelessWidget {
  final String label;
  final int stars;
  const _RatingLine({required this.label, required this.stars});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        SizedBox(
          width: 62,
          child: Text(
            label,
            style: const TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w600,
              color: AppColors.subtle,
            ),
          ),
        ),
        _Stars(stars: stars, size: 17),
        const SizedBox(width: 8),
        Text(
          '$stars/5',
          style: const TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w700,
            color: AppColors.navy,
          ),
        ),
      ],
    );
  }
}

class _Stars extends StatelessWidget {
  final int stars;
  final double size;
  const _Stars({required this.stars, required this.size});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (var i = 1; i <= 5; i++)
          Icon(
            i <= stars ? Icons.star_rounded : Icons.star_border_rounded,
            size: size,
            color: i <= stars ? const Color(0xFFF5A623) : AppColors.cardBorder,
          ),
      ],
    );
  }
}

class _Empty extends StatelessWidget {
  const _Empty();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(
              Icons.star_border_rounded,
              size: 58,
              color: AppColors.subtle,
            ),
            const SizedBox(height: 14),
            const Text(
              'No ratings yet',
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w700,
                color: AppColors.navy,
              ),
            ),
            const SizedBox(height: 6),
            const Text(
              'Rate delivered orders from My Orders.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 13, color: AppColors.subtle),
            ),
          ],
        ),
      ),
    );
  }
}
