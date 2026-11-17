import 'package:flutter/material.dart';
import 'package:lottie/lottie.dart';

import '../../core/theme/app_theme.dart';

class SplashScreen extends StatelessWidget {
  const SplashScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.white,
      body: Center(
        child: Lottie.asset(
          'assets/sopzy.lottie',
          width: 240,
          height: 240,
          fit: BoxFit.contain,
          repeat: false,
          errorBuilder: (context, error, stackTrace) {
            return Image.asset('assets/logo.png', width: 180);
          },
        ),
      ),
    );
  }
}
