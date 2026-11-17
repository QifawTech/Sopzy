import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:video_player/video_player.dart';

import '../../core/di/injection.dart';
import '../../core/widgets/app_image.dart';
import '../../data/datasources/remote_datasources.dart';
import '../../data/models/models.dart';
import '../../domain/usecases/usecases.dart';

final Set<String> _attemptedCustomers = {};

Future<void> showPopupAdIfNeeded(BuildContext context) async {
  try {
    final ads = await sl<StoreRemoteDataSource>().getCustomerPopupAds();
    if (ads.isEmpty || !context.mounted) return;
    final customerId = await _customerId();
    if (customerId == null || !context.mounted) return;
    if (!_attemptedCustomers.add(customerId)) return;
    final prefs = await SharedPreferences.getInstance();
    final key = 'customer_popup_seen_$customerId';
    final seen = (prefs.getStringList(key) ?? const <String>[]).toSet();
    PopupAdModel? next;
    for (final ad in ads) {
      if (!seen.contains(ad.id)) {
        next = ad;
        break;
      }
    }
    if (next == null || !context.mounted) return;
    await _showPopupAd(context, next);
    await prefs.setStringList(key, [...seen, next.id]);
  } catch (_) {}
}

Future<String?> _customerId() async {
  try {
    final profile = await sl<GetProfile>().call();
    return profile.id.isEmpty ? null : profile.id;
  } catch (_) {
    return null;
  }
}

Future<void> _showPopupAd(BuildContext context, PopupAdModel ad) {
  return showGeneralDialog<void>(
    context: context,
    barrierDismissible: false,
    barrierLabel: 'Advertisement',
    barrierColor: Colors.black.withValues(alpha: 0.72),
    transitionDuration: const Duration(milliseconds: 220),
    pageBuilder: (_, _, _) => PopupAdDialog(ad: ad),
    transitionBuilder: (_, animation, _, child) {
      final curved = CurvedAnimation(
        parent: animation,
        curve: Curves.easeOutCubic,
      );
      return FadeTransition(
        opacity: curved,
        child: ScaleTransition(
          scale: Tween<double>(begin: 0.94, end: 1).animate(curved),
          child: child,
        ),
      );
    },
  );
}

class PopupAdDialog extends StatelessWidget {
  final PopupAdModel ad;

  const PopupAdDialog({super.key, required this.ad});

  @override
  Widget build(BuildContext context) {
    return Dialog(
      backgroundColor: Colors.transparent,
      insetPadding: const EdgeInsets.symmetric(horizontal: 22, vertical: 40),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 420),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(20),
          child: Material(
            color: Colors.white,
            child: Stack(
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    ad.mediaType == 'video'
                        ? _VideoAd(url: ad.mediaUrl)
                        : SizedBox(
                            width: double.infinity,
                            child: AppImage(
                              image: ad.mediaUrl,
                              fit: BoxFit.cover,
                              fallbackIcon: Icons.image_outlined,
                            ),
                          ),
                    if (ad.title.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.fromLTRB(18, 14, 18, 16),
                        child: Text(
                          ad.title,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: Color(0xFF272A28),
                            fontSize: 15,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                  ],
                ),
                Positioned(
                  top: 8,
                  right: 8,
                  child: Material(
                    color: Colors.black.withValues(alpha: 0.55),
                    shape: const CircleBorder(),
                    child: InkWell(
                      customBorder: const CircleBorder(),
                      onTap: () => Navigator.of(context).pop(),
                      child: const Padding(
                        padding: EdgeInsets.all(7),
                        child: Icon(
                          Icons.close_rounded,
                          color: Colors.white,
                          size: 20,
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _VideoAd extends StatefulWidget {
  final String url;

  const _VideoAd({required this.url});

  @override
  State<_VideoAd> createState() => _VideoAdState();
}

class _VideoAdState extends State<_VideoAd> {
  late final VideoPlayerController _controller;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _controller = VideoPlayerController.networkUrl(Uri.parse(widget.url));
    _controller
        .initialize()
        .then((_) async {
          if (!mounted) return;
          await _controller.setLooping(true);
          await _controller.setVolume(0);
          await _controller.play();
          if (mounted) setState(() {});
        })
        .catchError((_) {
          if (mounted) setState(() => _failed = true);
        });
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_failed || !_controller.value.isInitialized) {
      return AspectRatio(
        aspectRatio: 16 / 9,
        child: ColoredBox(
          color: Colors.black,
          child: Center(
            child: _failed
                ? const Icon(
                    Icons.videocam_off_outlined,
                    color: Colors.white54,
                    size: 34,
                  )
                : const SizedBox(
                    width: 26,
                    height: 26,
                    child: CircularProgressIndicator(
                      color: Colors.white,
                      strokeWidth: 2,
                    ),
                  ),
          ),
        ),
      );
    }
    return AspectRatio(
      aspectRatio: _controller.value.aspectRatio,
      child: VideoPlayer(_controller),
    );
  }
}
