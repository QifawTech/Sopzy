import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';

/// Swiggy-style vertical tracker. Dots + line, current step highlighted.
class OrderTimeline extends StatelessWidget {
  final String status;
  const OrderTimeline({super.key, required this.status});

  static const _steps = ['Order Placed', 'Preparing', 'Rider Picked', 'Delivered'];

  int get _index {
    switch (status) {
      case 'pending':
      case 'confirmed':
        return 0;
      case 'preparing':
      case 'ready':
        return 1;
      case 'handed_over':
        return 2;
      case 'delivered':
        return 3;
      default:
        return 0;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        for (var i = 0; i < _steps.length; i++)
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Column(
                children: [
                  Container(
                    width: 22,
                    height: 22,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: i < _index
                          ? AppColors.success
                          : i == _index
                              ? AppColors.coral
                              : AppColors.mutedBg,
                      border: i == _index
                          ? Border.all(color: AppColors.coral, width: 2)
                          : null,
                    ),
                    child: i < _index
                        ? const Icon(Icons.check, size: 14, color: Colors.white)
                        : i == _index
                            ? Container(
                                margin: const EdgeInsets.all(6),
                                decoration: const BoxDecoration(
                                    shape: BoxShape.circle, color: Colors.white),
                              )
                            : null,
                  ),
                  if (i < _steps.length - 1)
                    Container(
                      width: 2,
                      height: 26,
                      color: i < _index ? AppColors.success : AppColors.cardBorder,
                    ),
                ],
              ),
              const SizedBox(width: 12),
              Padding(
                padding: const EdgeInsets.only(top: 2),
                child: Text(
                  _steps[i],
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: i == _index ? FontWeight.w700 : FontWeight.w500,
                    color: i <= _index ? AppColors.navy : AppColors.subtle,
                  ),
                ),
              ),
            ],
          ),
      ],
    );
  }
}
