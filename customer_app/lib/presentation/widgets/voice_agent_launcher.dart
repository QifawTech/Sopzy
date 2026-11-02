import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:video_player/video_player.dart';

import '../../core/config/voice_config.dart';
import '../../core/di/injection.dart';
import '../../core/theme/app_theme.dart';
import '../../domain/entities/entities.dart';
import '../blocs/voice/voice_bloc.dart';

/// The voice agent, as it appears inside one store.
///
/// Mounted by StoreScreen in the Scaffold's floatingActionButton slot, which is
/// otherwise unused -- the cart lives in the AppBar, so nothing competes for
/// the bottom of the screen yet. When a "View cart" bar is added later, this is
/// the thing that has to move.
///
/// Unlike the web widget this never starts a call on its own. On the web the
/// invitation card exists only because a browser will not hand over the
/// microphone outside a tap. A phone has no such rule, and a call that begins
/// recording -- and costing -- the moment a store is opened is the wrong
/// default. Here the tap is the consent, and the button says plainly what it
/// does instead of a card explaining it afterwards.
class VoiceAgentLauncher extends StatelessWidget {
  final Store store;

  const VoiceAgentLauncher({super.key, required this.store});

  @override
  Widget build(BuildContext context) {
    // A build without the three --dart-define values has no voice feature at
    // all, and behaves exactly as the app did before it was added.
    if (!VoiceConfig.isConfigured) return const SizedBox.shrink();

    return BlocProvider<VoiceBloc>(
      create: (_) => VoiceBloc(sl()),
      child: _VoiceLauncherView(store: store),
    );
  }
}

class _VoiceLauncherView extends StatefulWidget {
  final Store store;
  const _VoiceLauncherView({required this.store});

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
                : 'Sopzy needs the microphone to take your order.',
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

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<VoiceBloc, VoiceState>(
      listener: _onStateChange,
      builder: (context, state) {
        if (state is VoiceConnecting) {
          return _CallPill(
            label: 'Connecting…',
            agentSpeaking: false,
            live: false,
            onStop: () => context.read<VoiceBloc>().add(const VoiceStopRequested()),
          );
        }

        if (state is VoiceLive) {
          return _CallPill(
            label: state.agentSpeaking ? 'Speaking…' : 'Listening…',
            agentSpeaking: state.agentSpeaking,
            live: true,
            onStop: () => context.read<VoiceBloc>().add(const VoiceStopRequested()),
          );
        }

        return FloatingActionButton.extended(
          onPressed: () => context
              .read<VoiceBloc>()
              .add(VoiceStartRequested(widget.store.storeId)),
          backgroundColor: AppColors.coral,
          foregroundColor: AppColors.white,
          icon: const Icon(Icons.mic, size: 20),
          label: const Text(
            'Order by talking',
            style: TextStyle(fontWeight: FontWeight.w600),
          ),
        );
      },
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
      await c.play();
    }
    setState(() {
      _calm = calm;
      _talk = talk;
      _ready = true;
    });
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
                duration: const Duration(milliseconds: 300),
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
