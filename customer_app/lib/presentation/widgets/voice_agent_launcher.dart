import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:video_player/video_player.dart';

import '../../core/config/voice_config.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../domain/entities/entities.dart';
import '../blocs/voice/voice_bloc.dart';

/// The voice agent, in one of two modes.
///
/// With a [store] it takes orders inside that store. StoreScreen mounts it in
/// the Scaffold's floatingActionButton slot, which is otherwise unused -- the
/// cart lives in the AppBar, so nothing competes for the bottom of the screen
/// yet. When a "View cart" bar is added later, this is the thing that has to
/// move.
///
/// Without one it is the discovery agent on the home tab: the customer names a
/// dish, hears which nearby shops sell it, and sees those shops as cards. It
/// cannot order; tapping a card hands the customer to that store, via
/// [onOpenShop], where the in-store agent takes over.
///
/// Unlike the web widget this never starts a call on its own. On the web the
/// invitation card exists only because a browser will not hand over the
/// microphone outside a tap. A phone has no such rule, and a call that begins
/// recording -- and costing -- the moment a screen is opened is the wrong
/// default. Here the tap is the consent, and the button says plainly what it
/// does instead of a card explaining it afterwards.
class VoiceAgentLauncher extends StatelessWidget {
  final Store? store;

  /// Discovery only: lets the agent greet the customer by name.
  final String? customerName;

  /// Discovery only: lets Sopzy put the shops this customer holds a coupon for
  /// at the top of the answer, and name the coupon out loud.
  final String? customerId;

  /// Discovery only: opens the store a shop card was tapped for, by slug.
  final ValueChanged<String>? onOpenShop;

  const VoiceAgentLauncher({
    super.key,
    this.store,
    this.customerName,
    this.customerId,
    this.onOpenShop,
  });

  @override
  Widget build(BuildContext context) {
    // A build without this mode's --dart-define values has no voice feature
    // here at all, and behaves exactly as the app did before it was added.
    final configured = store != null
        ? VoiceConfig.isConfigured
        : VoiceConfig.isDiscoveryConfigured;
    if (!configured) return const SizedBox.shrink();

    return BlocProvider<VoiceBloc>(
      create: (_) => VoiceBloc(sl()),
      child: _VoiceLauncherView(
        store: store,
        customerName: customerName,
        customerId: customerId,
        onOpenShop: onOpenShop,
      ),
    );
  }
}

class _VoiceLauncherView extends StatefulWidget {
  final Store? store;
  final String? customerName;
  final String? customerId;
  final ValueChanged<String>? onOpenShop;
  const _VoiceLauncherView({
    required this.store,
    required this.customerName,
    required this.customerId,
    required this.onOpenShop,
  });

  @override
  State<_VoiceLauncherView> createState() => _VoiceLauncherViewState();
}

class _VoiceLauncherViewState extends State<_VoiceLauncherView>
    with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  /// Leaving the app ends the call. The agent cannot usefully talk to someone
  /// who has switched to another app, and a room left open keeps the
  /// microphone and the meter running.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.detached) {
      final bloc = context.read<VoiceBloc>();
      if (bloc.isActive) bloc.add(const VoiceStopRequested());
    }
  }

  void _onStateChange(BuildContext context, VoiceState state) {
    if (state is VoiceDenied) {
      final messenger = ScaffoldMessenger.of(context);
      messenger.hideCurrentSnackBar();
      messenger.showSnackBar(
        SnackBar(
          content: Text(
            state.permanent
                ? 'Microphone is off for Sopzy.'
                : widget.store != null
                    ? 'Sopzy needs the microphone to take your order.'
                    : 'Sopzy needs the microphone to hear what you would like.',
          ),
          // Once permanently denied the system prompt never appears again, so
          // without this route the button would look broken forever.
          action: state.permanent
              ? SnackBarAction(
                  label: 'Settings',
                  textColor: AppColors.white,
                  onPressed: openAppSettings,
                )
              : null,
        ),
      );
    } else if (state is VoiceFailure) {
      final messenger = ScaffoldMessenger.of(context);
      messenger.hideCurrentSnackBar();
      messenger.showSnackBar(
        SnackBar(content: Text(state.message), backgroundColor: AppColors.danger),
      );
    }
  }

  /// A tapped shop card ends the call before leaving: the store screen has its
  /// own agent, and this one must not keep listening underneath it.
  void _openShop(BuildContext context, DiscoveredShop shop) {
    final bloc = context.read<VoiceBloc>();
    bloc
      ..add(const VoiceStopRequested())
      ..add(const VoiceShopsDismissed());
    widget.onOpenShop?.call(shop.storeId);
  }

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<VoiceBloc, VoiceState>(
      listener: _onStateChange,
      builder: (context, state) {
        final Widget control;
        if (state is VoiceConnecting) {
          control = _CallPill(
            label: 'Connecting…',
            agentSpeaking: false,
            live: false,
            onStop: () => context.read<VoiceBloc>().add(const VoiceStopRequested()),
          );
        } else if (state is VoiceLive) {
          control = _CallPill(
            label: state.agentSpeaking ? 'Speaking…' : 'Listening…',
            agentSpeaking: state.agentSpeaking,
            live: true,
            onStop: () => context.read<VoiceBloc>().add(const VoiceStopRequested()),
          );
        } else {
          final inStore = widget.store != null;
          control = FloatingActionButton.extended(
            onPressed: () => context.read<VoiceBloc>().add(VoiceStartRequested(
                  widget.store?.storeId,
                  customerName: widget.customerName,
                  customerId: widget.customerId,
                )),
            backgroundColor: AppColors.coral,
            foregroundColor: AppColors.white,
            icon: const Icon(Icons.mic, size: 20),
            label: Text(
              inStore ? 'Order by talking' : 'Find food by talking',
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
          );
        }

        final shops = state is VoiceLive
            ? state.shops
            : state is VoiceIdle
                ? state.shops
                : const <DiscoveredShop>[];
        // Inside a store there are never shops, so that screen keeps exactly
        // the layout it always had.
        if (shops.isEmpty) return control;

        return Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            _ShopCards(
              shops: shops,
              onOpen: (shop) => _openShop(context, shop),
              onClose: () =>
                  context.read<VoiceBloc>().add(const VoiceShopsDismissed()),
            ),
            const SizedBox(height: 12),
            control,
          ],
        );
      },
    );
  }
}

/// The shops the discovery agent just read out, as tappable cards, nearest
/// first -- the same order the agent spoke them in. Tapping one opens that
/// store; the agent tells the customer to do exactly that.
class _ShopCards extends StatelessWidget {
  final List<DiscoveredShop> shops;
  final ValueChanged<DiscoveredShop> onOpen;
  final VoidCallback onClose;

  const _ShopCards({
    required this.shops,
    required this.onOpen,
    required this.onClose,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: MediaQuery.sizeOf(context).width - 32,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // On a pill of its own: the strip floats over the home feed, and bare
          // text there would be unreadable.
          Container(
            padding: const EdgeInsets.fromLTRB(14, 4, 4, 4),
            decoration: BoxDecoration(
              color: AppColors.white,
              borderRadius: BorderRadius.circular(999),
              border: Border.all(color: AppColors.cardBorder),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text(
                  'Shops near you',
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: AppColors.navy,
                  ),
                ),
                IconButton(
                  onPressed: onClose,
                  tooltip: 'Close',
                  visualDensity: VisualDensity.compact,
                  icon: const Icon(Icons.close, size: 18, color: AppColors.subtle),
                ),
              ],
            ),
          ),
          const SizedBox(height: 8),
          SizedBox(
            // A coupon badge adds a row, so the strip grows only when one is
            // actually shown -- an answer with no coupons keeps its old height.
            height: shops.any((s) => s.hasCoupon) ? 124 : 96,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: shops.length,
              separatorBuilder: (_, _) => const SizedBox(width: 10),
              itemBuilder: (context, i) =>
                  _ShopCard(shop: shops[i], onTap: () => onOpen(shops[i])),
            ),
          ),
        ],
      ),
    );
  }
}

class _ShopCard extends StatelessWidget {
  final DiscoveredShop shop;
  final VoidCallback onTap;

  const _ShopCard({required this.shop, required this.onTap});

  static String _rupees(double v) =>
      '₹${v == v.roundToDouble() ? v.toInt() : v.toStringAsFixed(2)}';

  /// The coupon the customer already holds here, in the fewest words that fit
  /// a 210px card. Empty when they hold none, and the badge is then not built.
  static String _couponLabel(DiscoveredShop shop) {
    if (shop.mealCoupon > 0 && shop.deliveryCoupon) {
      return '${_rupees(shop.mealCoupon)} off · Free delivery';
    }
    if (shop.mealCoupon > 0) return '${_rupees(shop.mealCoupon)} coupon';
    if (shop.deliveryCoupon) return 'Free delivery';
    return '';
  }

  @override
  Widget build(BuildContext context) {
    final meta = [
      if (shop.distanceKm != null) '${shop.distanceKm} km',
      if (shop.cheapest > 0) 'from ${_rupees(shop.cheapest)}',
    ].join(' · ');
    final coupon = _couponLabel(shop);

    return Material(
      color: AppColors.white,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          width: 210,
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: AppColors.cardBorder),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      shop.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w600,
                        color: AppColors.navy,
                      ),
                    ),
                  ),
                  const Icon(Icons.chevron_right, size: 20, color: AppColors.coral),
                ],
              ),
              if (meta.isNotEmpty) ...[
                const SizedBox(height: 4),
                Text(
                  meta,
                  style: const TextStyle(fontSize: 13, color: AppColors.subtle),
                ),
              ],
              if (shop.items.isNotEmpty) ...[
                const SizedBox(height: 4),
                Text(
                  shop.items.join(', '),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 12, color: AppColors.subtle),
                ),
              ],
              // The reason this shop is at the top of the list, said on the
              // card as well as out loud -- the agent's sentence is gone the
              // moment it finishes speaking, the badge is still there to tap.
              if (coupon.isNotEmpty) ...[
                const SizedBox(height: 6),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: AppColors.coral.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(Icons.local_offer,
                          size: 11, color: AppColors.coral),
                      const SizedBox(width: 4),
                      Text(
                        coupon,
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: AppColors.coral,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// While the agent talks the menu stays in charge of the screen. The avatar
/// floats on her own above a bar thin enough to read past, so she reads as the
/// person the customer is talking to while the menu stays visible around her.
/// The bar carries the one control that matters: a way to hang up.
class _CallPill extends StatelessWidget {
  final String label;
  final bool agentSpeaking;
  final bool live;
  final VoidCallback onStop;

  const _CallPill({
    required this.label,
    required this.agentSpeaking,
    required this.live,
    required this.onStop,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        _VoiceAvatar(size: 160, speaking: agentSpeaking, live: live),
        const SizedBox(height: 12),
        Container(
          constraints: const BoxConstraints(maxWidth: 420),
          padding: const EdgeInsets.fromLTRB(6, 6, 6, 6),
          decoration: BoxDecoration(
            color: AppColors.white,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: AppColors.cardBorder),
            boxShadow: const [
              BoxShadow(
                color: Color(0x1F000000),
                blurRadius: 30,
                offset: Offset(0, 8),
              ),
            ],
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              const SizedBox(width: 10),
              Flexible(
                child: Text(
                  label,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w500,
                    color: AppColors.navy,
                  ),
                ),
              ),
              const SizedBox(width: 10),
              TextButton.icon(
                onPressed: onStop,
                style: TextButton.styleFrom(
                  backgroundColor: AppColors.danger,
                  foregroundColor: AppColors.white,
                  padding:
                      const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
                icon: const Icon(Icons.call_end, size: 16),
                label: const Text(
                  'Stop',
                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// One shared 3D assistant is the agent's face in every store -- the same
/// person the web menu shows, so a customer who has used one recognises the
/// other. She is two short, silent, looping clips in a round white frame: a
/// calm clip that plays the whole time, and a talking clip that fades in over
/// it while she speaks. Both ship with the app, so there is no mid-call fetch.
///
/// A coral halo breathes around her edge while the call is live and burns
/// brighter and quicker while she talks -- the only turn-taking signal the
/// screen has. Until the clips are ready, or if they fail outright, the frame
/// holds a mic icon so the call never shows an empty circle.
class _VoiceAvatar extends StatefulWidget {
  final double size;
  final bool speaking;
  final bool live;

  const _VoiceAvatar({
    required this.size,
    required this.speaking,
    required this.live,
  });

  @override
  State<_VoiceAvatar> createState() => _VoiceAvatarState();
}

class _VoiceAvatarState extends State<_VoiceAvatar>
    with SingleTickerProviderStateMixin {
  VideoPlayerController? _calm;
  VideoPlayerController? _talk;
  late final AnimationController _halo;
  bool _ready = false;

  @override
  void initState() {
    super.initState();
    // Drives the halo. It runs for the whole call; only its depth changes with
    // who is talking, so there is no restart when she begins a sentence.
    _halo = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1400),
    )..repeat(reverse: true);
    _load();
  }

  Future<void> _load() async {
    final calm = VideoPlayerController.asset('assets/voice/listening.mp4');
    final talk = VideoPlayerController.asset('assets/voice/speaking.mp4');
    try {
      await Future.wait([calm.initialize(), talk.initialize()]);
    } catch (_) {
      // A clip that will not decode on this device is not worth a broken call:
      // drop both and let the mic fallback stand in.
      await calm.dispose();
      await talk.dispose();
      return;
    }
    if (!mounted) {
      await calm.dispose();
      await talk.dispose();
      return;
    }
    // Silent and looping: an unmuted clip would talk over the agent.
    for (final c in [calm, talk]) {
      await c.setLooping(true);
      await c.setVolume(0);
    }
    // Only the calm clip free-runs. The talking clip is driven by `speaking`
    // instead: left looping for the whole call it drifts, so a sentence could
    // begin on one of its closed-mouth frames and the mouth looked shut while
    // audio was playing.
    await calm.play();
    setState(() {
      _calm = calm;
      _talk = talk;
      _ready = true;
    });
    await _syncTalk();
  }

  /// Rewinds and plays the talking clip while she speaks; parks it otherwise.
  ///
  /// The rewind is the whole point: frame 0 is a mouth opening, so every
  /// sentence starts there rather than at whatever position a free-running
  /// loop happened to have reached. It does not make the mouth match the
  /// words -- a recorded clip cannot -- it only fixes the start and the end.
  Future<void> _syncTalk() async {
    final talk = _talk;
    if (talk == null) return;
    try {
      if (widget.speaking) {
        await talk.seekTo(Duration.zero);
        await talk.play();
      } else {
        await talk.pause();
      }
    } catch (_) {
      // A disposed or wedged controller must never take the call down.
    }
  }

  @override
  void didUpdateWidget(_VoiceAvatar oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.speaking != oldWidget.speaking) _syncTalk();
  }

  @override
  void dispose() {
    _halo.dispose();
    _calm?.dispose();
    _talk?.dispose();
    super.dispose();
  }

  /// Fills the round frame with a clip whatever its aspect ratio, cropping the
  /// overflow rather than letterboxing it.
  Widget _fill(VideoPlayerController c) => FittedBox(
        fit: BoxFit.cover,
        clipBehavior: Clip.hardEdge,
        child: SizedBox(
          width: c.value.size.width,
          height: c.value.size.height,
          child: VideoPlayer(c),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final face = _ready
        ? Stack(
            fit: StackFit.expand,
            children: [
              _fill(_calm!),
              // The calm clip plays underneath at all times; the talking clip
              // fades in over it when she speaks, so the switch has no cut.
              AnimatedOpacity(
                opacity: widget.speaking ? 1 : 0,
                duration: const Duration(milliseconds: 100),
                child: _fill(_talk!),
              ),
            ],
          )
        : Icon(Icons.mic, size: widget.size * 0.32, color: AppColors.coral);

    return AnimatedBuilder(
      animation: _halo,
      builder: (context, child) {
        // No call, no halo -- a glow with nothing happening behind it is noise.
        final depth = widget.live ? (widget.speaking ? 1.0 : 0.45) : 0.0;
        final pulse = 0.6 + (_halo.value * 0.4);
        final spread = 10 * depth * pulse;

        return Container(
          width: widget.size,
          height: widget.size,
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: AppColors.white,
            border: Border.all(color: AppColors.cardBorder),
            boxShadow: [
              const BoxShadow(
                color: Color(0x1F000000),
                blurRadius: 30,
                offset: Offset(0, 8),
              ),
              if (depth > 0)
                BoxShadow(
                  color: AppColors.coral.withValues(alpha: 0.55 * depth * pulse),
                  blurRadius: 18 + spread * 2,
                  spreadRadius: spread,
                ),
            ],
          ),
          child: child,
        );
      },
      child: face,
    );
  }
}
