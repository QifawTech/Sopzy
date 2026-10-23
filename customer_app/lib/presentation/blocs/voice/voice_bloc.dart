import 'dart:async';

import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:livekit_client/livekit_client.dart';
import 'package:permission_handler/permission_handler.dart';

import '../../../data/datasources/voice_token_datasource.dart';

// --- Events ------------------------------------------------------------------

abstract class VoiceEvent extends Equatable {
  const VoiceEvent();
  @override
  List<Object?> get props => [];
}

/// The customer tapped the button. Carries the store's slug, which is the only
/// thing that tells the agent which menu it is talking about.
class VoiceStartRequested extends VoiceEvent {
  final String slug;
  const VoiceStartRequested(this.slug);
  @override
  List<Object?> get props => [slug];
}

class VoiceStopRequested extends VoiceEvent {
  const VoiceStopRequested();
}

class _VoiceConnected extends VoiceEvent {
  const _VoiceConnected();
}

class _VoiceSpeakingChanged extends VoiceEvent {
  final bool agentSpeaking;
  const _VoiceSpeakingChanged(this.agentSpeaking);
  @override
  List<Object?> get props => [agentSpeaking];
}

class _VoiceEnded extends VoiceEvent {
  const _VoiceEnded();
}

class _VoiceFailed extends VoiceEvent {
  final String message;
  const _VoiceFailed(this.message);
  @override
  List<Object?> get props => [message];
}

// --- States ------------------------------------------------------------------

abstract class VoiceState extends Equatable {
  const VoiceState();
  @override
  List<Object?> get props => [];
}

class VoiceIdle extends VoiceState {
  const VoiceIdle();
}

class VoiceConnecting extends VoiceState {
  const VoiceConnecting();
}

class VoiceLive extends VoiceState {
  final bool agentSpeaking;
  const VoiceLive({this.agentSpeaking = false});
  @override
  List<Object?> get props => [agentSpeaking];
}

/// The microphone was refused. [permanent] means the system will not ask again,
/// so the only way forward is the app's settings page.
class VoiceDenied extends VoiceState {
  final bool permanent;
  const VoiceDenied({required this.permanent});
  @override
  List<Object?> get props => [permanent];
}

class VoiceFailure extends VoiceState {
  final String message;
  const VoiceFailure(this.message);
  @override
  List<Object?> get props => [message];
}

// --- Bloc --------------------------------------------------------------------

/// Owns the call: permission, ticket, LiveKit room, and tearing all of it down.
///
/// One of these is created per StoreScreen and closed when that screen is left,
/// which is what guarantees a call cannot outlive the screen that started it.
/// A forgotten room keeps the microphone open and keeps costing money from a
/// screen nobody is looking at.
class VoiceBloc extends Bloc<VoiceEvent, VoiceState> {
  final VoiceTokenDataSource _tokens;

  Room? _room;
  EventsListener<RoomEvent>? _listener;

  VoiceBloc(this._tokens) : super(const VoiceIdle()) {
    on<VoiceStartRequested>(_onStart);
    on<VoiceStopRequested>(_onStop);
    on<_VoiceConnected>((_, emit) => emit(const VoiceLive()));
    on<_VoiceSpeakingChanged>((e, emit) {
      if (state is VoiceLive) emit(VoiceLive(agentSpeaking: e.agentSpeaking));
    });
    on<_VoiceEnded>((_, emit) async {
      await _teardown();
      emit(const VoiceIdle());
    });
    on<_VoiceFailed>((e, emit) async {
      await _teardown();
      emit(VoiceFailure(e.message));
    });
  }

  bool get isActive => _room != null;

  Future<void> _onStart(VoiceStartRequested e, Emitter<VoiceState> emit) async {
    if (_room != null) return;

    final status = await Permission.microphone.request();
    if (!status.isGranted) {
      emit(VoiceDenied(permanent: status.isPermanentlyDenied));
      return;
    }

    emit(const VoiceConnecting());

    try {
      final ticket = await _tokens.fetchToken(slug: e.slug);

      final room = Room(
        roomOptions: const RoomOptions(adaptiveStream: true, dynacast: true),
      );
      _room = room;

      // Attached before connect so nothing that happens during the handshake is
      // missed.
      final listener = room.createListener();
      _listener = listener;

      listener
        ..on<ActiveSpeakersChangedEvent>((ev) {
          final me = room.localParticipant?.identity;
          final agentTalking =
              ev.speakers.any((p) => p.identity != me);
          add(_VoiceSpeakingChanged(agentTalking));
        })
        ..on<RoomDisconnectedEvent>((_) => add(const _VoiceEnded()));

      await room.connect(ticket.livekitUrl, ticket.token);

      // If the screen was left while the handshake was in flight, _room was
      // already cleared by _teardown -- so this room is an orphan and must not
      // be allowed to open a microphone.
      if (_room != room) {
        await room.disconnect();
        await room.dispose();
        return;
      }

      await room.localParticipant?.setMicrophoneEnabled(true);

      // A voice agent is held like a speakerphone call, not pressed to the ear.
      // Best-effort: iOS/Android only, and some devices refuse it.
      try {
        await AudioManager.instance.setSpeakerOutputPreferred(true);
      } catch (_) {}

      add(const _VoiceConnected());
    } on VoiceTokenException catch (err) {
      add(_VoiceFailed(err.message));
    } catch (_) {
      add(const _VoiceFailed('Could not start the call.'));
    }
  }

  Future<void> _onStop(VoiceStopRequested e, Emitter<VoiceState> emit) async {
    await _teardown();
    emit(const VoiceIdle());
  }

  Future<void> _teardown() async {
    final room = _room;
    final listener = _listener;
    // Cleared first so a connect still in flight sees the room is no longer
    // the current one and disposes itself.
    _room = null;
    _listener = null;

    try {
      await listener?.dispose();
    } catch (_) {}
    try {
      await room?.disconnect();
    } catch (_) {}
    try {
      await room?.dispose();
    } catch (_) {}
  }

  @override
  Future<void> close() async {
    await _teardown();
    return super.close();
  }
}
