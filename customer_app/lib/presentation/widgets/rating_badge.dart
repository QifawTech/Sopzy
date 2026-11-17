import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';

/// Green rating chip for dish photos, like Swiggy's star badge.
class RatingBadge extends StatelessWidget {
  final double rating;
  final double fontSize;
  const RatingBadge({super.key, required this.rating, this.fontSize = 11});

  @override
  Widget build(BuildContext context) {
    final text = rating.toStringAsFixed(1);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
      decoration: BoxDecoration(
        color: AppColors.success,
        borderRadius: BorderRadius.circular(6),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(Icons.star, color: Colors.white, size: fontSize + 1),
          const SizedBox(width: 2),
          Text(text,
              style: TextStyle(
                  color: Colors.white,
                  fontSize: fontSize,
                  fontWeight: FontWeight.w800)),
        ],
      ),
    );
  }
}
