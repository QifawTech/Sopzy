import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';

/// Dish average: star + 4.3 (12). Hidden when never rated.
class DishRating extends StatelessWidget {
  final double? rating;
  final int? count;
  final double size;
  const DishRating({super.key, required this.rating, this.count, this.size = 12});

  @override
  Widget build(BuildContext context) {
    if (rating == null) return const SizedBox.shrink();
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(Icons.star, size: size + 2, color: AppColors.coral),
        const SizedBox(width: 3),
        Text(
          count != null && count! > 0
              ? '${rating!.toStringAsFixed(1)} ($count)'
              : rating!.toStringAsFixed(1),
          style: TextStyle(fontSize: size, fontWeight: FontWeight.w700, color: AppColors.navy),
        ),
      ],
    );
  }
}
