import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:permission_handler/permission_handler.dart';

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
            store: widget.store,
            label: 'Connecting…',
            agentSpeaking: false,
            onStop: () => context.read<VoiceBloc>().add(const VoiceStopRequested()),
          );
        }

        if (state is VoiceLive) {
          return _CallPill(
            store: widget.store,
            label: state.agentSpeaking ? 'Speaking…' : 'Listening…',
            agentSpeaking: state.agentSpeaking,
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

/// While the agent talks the menu stays in charge of the screen. All that sits
/// on top is a bar thin enough to read past, carrying the one control that
/// matters: a way to hang up.
class _CallPill extends StatelessWidget {
  final Store store;
  final String label;
  final bool agentSpeaking;
  final VoidCallback onStop;

  const _CallPill({
    required this.store,
    required this.label,
    required this.agentSpeaking,
    required this.onStop,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      constraints: const BoxConstraints(maxWidth: 420),
      padding: const EdgeInsets.fromLTRB(6, 6, 6, 6),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: AppColors.cardBorder),
        boxShadow: const [
          BoxShadow(color: Color(0x1F000000), blurRadius: 30, offset: Offset(0, 8)),
        ],
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          _StoreAvatar(store: store, size: 36, speaking: agentSpeaking),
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
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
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
    );
  }
}

/// The restaurant's own logo is the agent's face. A generic robot would be one
/// more anonymous thing on the screen; the logo is what the customer just
/// tapped. Stores without one fall back to a mic.
class _StoreAvatar extends StatelessWidget {
  final Store store;
  final double size;
  final bool speaking;

  const _StoreAvatar({
    required this.store,
    required this.size,
    required this.speaking,
  });

  @override
  Widget build(BuildContext context) {
    final logo = store.logo;

    final face = (logo != null && logo.isNotEmpty)
        ? Image.network(
            logo,
            width: size,
            height: size,
            fit: BoxFit.cover,
            errorBuilder: (_, _, _) => _fallback(),
          )
        : _fallback();

    return AnimatedScale(
      // The only turn-taking signal the screen has. It moves when the agent
      // talks and is still when it is the customer's turn.
      scale: speaking ? 1.08 : 1.0,
      duration: const Duration(milliseconds: 180),
      child: Container(
        width: size,
        height: size,
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: AppColors.mutedBg,
          border: Border.all(
            color: speaking ? AppColors.coral : AppColors.cardBorder,
            width: 2,
          ),
        ),
        child: face,
      ),
    );
  }

  Widget _fallback() => Icon(
        Icons.mic,
        size: size * 0.5,
        color: AppColors.coral,
      );
}
