import 'dart:convert';

import 'package:flutter/material.dart';

/// One image widget for all customer photos.
/// Base64 text = memory image. Http link = network image. Empty = fallback icon.
ImageProvider? appImageProvider(String? image) {
  if (image == null || image.isEmpty) return null;
  try {
    if (image.startsWith('data:image')) {
      return MemoryImage(base64Decode(image.split(',').last));
    }
    return NetworkImage(image);
  } catch (_) {
    return null;
  }
}

class AppImage extends StatelessWidget {
  final String? image;
  final double? width;
  final double? height;
  final BoxFit fit;
  final IconData fallbackIcon;
  final double fallbackSize;
  final Color fallbackColor;

  const AppImage({
    super.key,
    required this.image,
    this.width,
    this.height,
    this.fit = BoxFit.cover,
    this.fallbackIcon = Icons.fastfood,
    this.fallbackSize = 32,
    this.fallbackColor = const Color(0xFFFF6B5B),
  });

  @override
  Widget build(BuildContext context) {
    if (image == null || image!.isEmpty) {
      return _fallback();
    }
    try {
      if (image!.startsWith('data:image')) {
        final bytes = base64Decode(image!.split(',').last);
        return Image.memory(
          bytes,
          width: width,
          height: height,
          fit: fit,
          errorBuilder: (_, __, ___) => _fallback(),
        );
      }
      return Image.network(
        image!,
        width: width,
        height: height,
        fit: fit,
        errorBuilder: (_, __, ___) => _fallback(),
      );
    } catch (_) {
      return _fallback();
    }
  }

  Widget _fallback() {
    return SizedBox(
      width: width,
      height: height,
      child: Center(
        child: Icon(fallbackIcon, color: fallbackColor, size: fallbackSize),
      ),
    );
  }
}
