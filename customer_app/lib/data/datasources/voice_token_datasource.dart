import 'dart:convert';
import 'package:http/http.dart' as http;
import '../../core/config/voice_config.dart';

/// What the voice platform hands back for one call.
class VoiceToken {
  final String token;
  final String livekitUrl;
  final String? room;

  const VoiceToken({required this.token, required this.livekitUrl, this.room});
}

class VoiceTokenException implements Exception {
  final String message;
  const VoiceTokenException(this.message);
  @override
  String toString() => message;
}

/// Asks the voice platform (Voice-Agent-backend) for a LiveKit ticket.
///
/// This is the one and only moment the app says what the call is about.
///
/// With a [slug] it is an in-store call: the slug travels with the call, and
/// the agent sends it to Sopzy as `?restaurantId=<slug>` on every menu, price
/// and order lookup.
///
/// Without one it is a discovery call on the home screen, made with the
/// separate discovery account. That account is single-tenant and REJECTS a slug
/// with a 401, so none is sent. Instead [context] carries per-call values (the
/// customer's name and location), which the platform hands to the agent's tools
/// as `{context_<key>}` -- e.g. the dish search reads `{context_lat}`.
///
/// The app never calls Sopzy's /voice-agent endpoints itself.
class VoiceTokenDataSource {
  final http.Client _client;

  VoiceTokenDataSource({http.Client? client}) : _client = client ?? http.Client();

  /// [language] is deliberately optional and normally left unset. The platform
  /// treats an explicit value as an override that BEATS the tenant's configured
  /// language, so hardcoding one here would silently ignore whatever the
  /// restaurant picked in the dashboard's Voice Config tab. Omitting the field
  /// lets the platform fall back to that setting, so changing the language
  /// there takes effect without shipping a new build.
  Future<VoiceToken> fetchToken({
    String? slug,
    String? language,
    Map<String, String>? context,
  }) async {
    final uri = Uri.parse('${VoiceConfig.httpBase}/api/v1/livekit/token');
    final inStore = slug != null && slug.isNotEmpty;

    http.Response res;
    try {
      res = await _client
          .post(
            uri,
            headers: {
              'Content-Type': 'application/json',
              'X-Tenant-ID':
                  inStore ? VoiceConfig.tenantId : VoiceConfig.discoveryTenantId,
              'X-API-Key':
                  inStore ? VoiceConfig.apiKey : VoiceConfig.discoveryApiKey,
            },
            body: jsonEncode({
              'participant_name': 'app-caller',
              if (language != null && language.isNotEmpty) 'language': language,
              // Sent under both names: the platform prefers sub_tenant_id and
              // falls back to restaurant_id, and older builds only know the
              // latter. The web widget sends both for the same reason.
              if (inStore) 'sub_tenant_id': slug,
              if (inStore) 'restaurant_id': slug,
              if (context != null && context.isNotEmpty) 'context': context,
            }),
          )
          .timeout(const Duration(seconds: 20));
    } catch (_) {
      throw const VoiceTokenException('Could not reach the voice service.');
    }

    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw VoiceTokenException(_errorFrom(res));
    }

    final Map<String, dynamic> body;
    try {
      body = jsonDecode(res.body) as Map<String, dynamic>;
    } catch (_) {
      throw const VoiceTokenException('Voice service sent an unreadable reply.');
    }

    final token = body['token'] as String?;
    final url = body['livekit_url'] as String?;
    if (token == null || token.isEmpty || url == null || url.isEmpty) {
      throw const VoiceTokenException('Voice service did not return a ticket.');
    }

    return VoiceToken(
      token: token,
      livekitUrl: resolveLivekitUrl(url),
      room: body['room'] as String?,
    );
  }

  /// The platform returns ws://localhost:7880 when LiveKit runs beside it. On a
  /// phone localhost is the phone, where there is no LiveKit at all -- so the
  /// call would fail with a confusing connection error. Borrow the host the
  /// build was already configured with, keeping the port LiveKit answers on.
  ///
  /// Verified against the running platform on 2026-10-15: the token response
  /// really does say ws://localhost:7880, so this is required, not defensive.
  static String resolveLivekitUrl(String fromServer) {
    final configuredHost = VoiceConfig.host;
    if (configuredHost == null || configuredHost.isEmpty) return fromServer;

    final Uri parsed;
    try {
      parsed = Uri.parse(fromServer);
    } catch (_) {
      return fromServer;
    }

    if (parsed.host != 'localhost' && parsed.host != '127.0.0.1') {
      return fromServer;
    }
    // A host that is itself localhost would gain nothing from the swap.
    if (configuredHost == 'localhost' || configuredHost == '127.0.0.1') {
      return fromServer;
    }

    return parsed.replace(host: configuredHost).toString();
  }

  String _errorFrom(http.Response res) {
    try {
      final body = jsonDecode(res.body);
      if (body is Map) {
        for (final key in ['detail', 'error', 'message']) {
          final v = body[key];
          if (v is String && v.isNotEmpty) return v;
        }
      }
    } catch (_) {
      // Non-JSON error body; fall through to the status code.
    }
    return 'Voice service refused the call (${res.statusCode}).';
  }
}
