import 'package:flutter/material.dart';

/// Indian veg / non-veg mark. Box with dot inside. Green = veg, red = non-veg.
class VegMark extends StatelessWidget {
  final bool isVeg;
  final double size;
  const VegMark({super.key, required this.isVeg, this.size = 16});

  @override
  Widget build(BuildContext context) {
    final color = isVeg ? const Color(0xFF1FA64B) : const Color(0xFFB5382C);
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: color, width: 1.5),
        borderRadius: BorderRadius.circular(3),
      ),
      child: Center(
        child: Container(
          width: size * 0.45,
          height: size * 0.45,
          decoration: BoxDecoration(shape: BoxShape.circle, color: color),
        ),
      ),
    );
  }
}
