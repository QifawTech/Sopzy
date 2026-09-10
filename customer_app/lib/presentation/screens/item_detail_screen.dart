import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';
import '../../domain/entities/entities.dart';

class ItemDetailScreen extends StatelessWidget {
  final MenuItem item;
  const ItemDetailScreen({super.key, required this.item});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Item Details')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              height: 220,
              decoration: BoxDecoration(color: AppColors.mutedBg, borderRadius: BorderRadius.circular(16)),
              child: item.image != null
                  ? ClipRRect(borderRadius: BorderRadius.circular(16), child: Image.network(item.image!, fit: BoxFit.cover, errorBuilder: (_, __, ___) => const Icon(Icons.fastfood, color: AppColors.coral, size: 80)))
                  : const Icon(Icons.fastfood, color: AppColors.coral, size: 80),
            ),
            const SizedBox(height: 20),
            Text(item.name, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.bold, color: AppColors.navy)),
            const SizedBox(height: 8),
            Text('Rs. ${item.price.toStringAsFixed(0)}', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700, color: AppColors.coral)),
            if (item.description != null && item.description!.isNotEmpty) ...[
              const SizedBox(height: 16),
              const Text('Description', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.navy)),
              const SizedBox(height: 6),
              Text(item.description!, style: const TextStyle(color: AppColors.subtle, fontSize: 14, height: 1.5)),
            ],
            const SizedBox(height: 32),
            ElevatedButton(
              onPressed: () {
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('Order placed successfully!'), backgroundColor: AppColors.success),
                );
                Navigator.of(context).pop();
              },
              child: const Padding(padding: EdgeInsets.symmetric(vertical: 4), child: Text('Order Now')),
            ),
          ],
        ),
      ),
    );
  }
}
