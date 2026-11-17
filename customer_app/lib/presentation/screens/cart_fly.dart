import 'dart:math' as math;

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/app_image.dart';
import '../blocs/cart/cart_bloc.dart';

/// Remembers where the last item was pressed and which photo to fly.
class CartFlyOrigin {
  static Offset? pos;
  static String? photo;

  /// Wrap an item card with this. Does not change the card itself.
  static Widget track({required String? photo, required Widget child}) =>
      Listener(
        onPointerDown: (e) {
          pos = e.position;
          CartFlyOrigin.photo = photo;
        },
        child: child,
      );
}

/// Wrap a screen's Scaffold. When the cart count goes up, the item photo
/// flies into the widget that carries [targetKey] (the cart icon).
class CartFlyScope extends StatefulWidget {
  final GlobalKey targetKey;
  final ValueNotifier<int> bump;
  final Widget child;
  const CartFlyScope({
    super.key,
    required this.targetKey,
    required this.bump,
    required this.child,
  });

  @override
  State<CartFlyScope> createState() => _CartFlyScopeState();
}

class _CartFlyScopeState extends State<CartFlyScope> {
  Offset _target() {
    final box =
        widget.targetKey.currentContext?.findRenderObject() as RenderBox?;
    if (box == null || !box.attached) {
      final size = MediaQuery.of(context).size;
      return Offset(size.width - 40, 40);
    }
    return box.localToGlobal(box.size.center(Offset.zero));
  }

  Future<void> _onCartGrew() async {
    // If a full page is open on top (item detail), wait until we are back.
    var tries = 0;
    while (mounted && !(ModalRoute.of(context)?.isCurrent ?? true)) {
      if (++tries > 40) return;
      await Future.delayed(const Duration(milliseconds: 250));
    }
    if (!mounted) return;
    await WidgetsBinding.instance.endOfFrame;
    if (!mounted) return;
    final size = MediaQuery.of(context).size;
    final from = CartFlyOrigin.pos ?? Offset(size.width / 2, size.height * 0.6);
    final photo = CartFlyOrigin.photo;
    CartFlyOrigin.pos = null;
    CartFlyOrigin.photo = null;
    late OverlayEntry entry;
    entry = OverlayEntry(
      builder: (_) => _FlyDot(
        from: from,
        photo: photo,
        target: _target,
        onDone: () {
          entry.remove();
          widget.bump.value++;
          AudioPlayer().play(AssetSource('sounds/added_to_cart.wav'));
        },
      ),
    );
    Overlay.of(context).insert(entry);
    AudioPlayer()
      ..setVolume(0.05)
      ..play(AssetSource('sounds/whoosh-soft.wav'));
  }

  @override
  Widget build(BuildContext context) {
    return BlocListener<CartBloc, CartState>(
      listenWhen: (p, c) => c.count > p.count,
      listener: (_, __) => _onCartGrew(),
      child: widget.child,
    );
  }
}

/// Small bounce on the cart icon when a photo lands.
class CartBounce extends StatefulWidget {
  final ValueNotifier<int> bump;
  final Widget child;
  const CartBounce({super.key, required this.bump, required this.child});

  @override
  State<CartBounce> createState() => _CartBounceState();
}

class _CartBounceState extends State<CartBounce>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c;

  @override
  void initState() {
    super.initState();
    _c = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 380),
    );
    widget.bump.addListener(_go);
  }

  void _go() => _c.forward(from: 0);

  @override
  void dispose() {
    widget.bump.removeListener(_go);
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: _c,
    builder: (_, child) => Transform.scale(
      scale: 1 + 0.35 * math.sin(math.pi * _c.value),
      child: child,
    ),
    child: widget.child,
  );
}

class _FlyDot extends StatefulWidget {
  final Offset from;
  final String? photo;
  final Offset Function() target;
  final VoidCallback onDone;
  const _FlyDot({
    required this.from,
    required this.photo,
    required this.target,
    required this.onDone,
  });

  @override
  State<_FlyDot> createState() => _FlyDotState();
}

class _FlyDotState extends State<_FlyDot> with SingleTickerProviderStateMixin {
  late final AnimationController _c;

  @override
  void initState() {
    super.initState();
    _c = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 620),
    );
    _c.addStatusListener((st) {
      if (st == AnimationStatus.completed) {
        WidgetsBinding.instance.addPostFrameCallback((_) => widget.onDone());
      }
    });
    _c.forward();
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _c,
      builder: (_, __) {
        final t = Curves.easeInOut.transform(_c.value);
        final a = widget.from;
        final b = widget.target();
        final ctrl = Offset((a.dx + b.dx) / 2, math.min(a.dy, b.dy) - 110);
        final u = 1 - t;
        final x = u * u * a.dx + 2 * u * t * ctrl.dx + t * t * b.dx;
        final y = u * u * a.dy + 2 * u * t * ctrl.dy + t * t * b.dy;
        final size = 46 * (1 - 0.6 * t);
        final op = t > 0.9 ? ((1 - t) * 10).clamp(0.0, 1.0) : 1.0;
        final img = widget.photo;
        return Positioned(
          left: x - size / 2,
          top: y - size / 2,
          width: size,
          height: size,
          child: IgnorePointer(
            child: Opacity(
              opacity: op,
              child: Container(
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: AppColors.coral,
                  border: Border.all(color: Colors.white, width: 2),
                  boxShadow: const [
                    BoxShadow(
                      color: Color(0x55000000),
                      blurRadius: 8,
                      offset: Offset(0, 3),
                    ),
                  ],
                ),
                clipBehavior: Clip.antiAlias,
                child: img != null && img.isNotEmpty
                    ? AppImage(
                        image: img,
                        fit: BoxFit.cover,
                        fallbackIcon: Icons.fastfood,
                      )
                    : const Icon(
                        Icons.shopping_cart,
                        color: Colors.white,
                        size: 18,
                      ),
              ),
            ),
          ),
        );
      },
    );
  }
}
