import 'package:flutter/material.dart';

import '../../core/config/legal_documents.dart';
import '../../core/theme/app_theme.dart';

class LegalScreen extends StatelessWidget {
  final LegalDocument document;
  const LegalScreen({super.key, required this.document});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(document.title)),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 32),
        children: [
          Text(
            document.title,
            style: const TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w900,
              color: AppColors.navy,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            document.updated,
            style: const TextStyle(fontSize: 12, color: AppColors.subtle),
          ),
          const SizedBox(height: 18),
          for (final section in document.sections) ...[
            Text(
              section.heading,
              style: const TextStyle(
                fontSize: 17,
                fontWeight: FontWeight.w800,
                color: AppColors.navy,
              ),
            ),
            const SizedBox(height: 8),
            for (final paragraph in section.paragraphs)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Text(
                  paragraph,
                  style: const TextStyle(
                    fontSize: 14,
                    height: 1.55,
                    color: AppColors.subtle,
                  ),
                ),
              ),
            for (final bullet in section.bullets)
              Padding(
                padding: const EdgeInsets.only(bottom: 7),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Padding(
                      padding: EdgeInsets.only(top: 7),
                      child: Icon(
                        Icons.circle,
                        size: 5,
                        color: AppColors.coral,
                      ),
                    ),
                    const SizedBox(width: 9),
                    Expanded(
                      child: Text(
                        bullet,
                        style: const TextStyle(
                          fontSize: 14,
                          height: 1.5,
                          color: AppColors.subtle,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            const SizedBox(height: 18),
          ],
        ],
      ),
    );
  }
}
