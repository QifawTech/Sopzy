/// Voice agent configuration, supplied at build time with --dart-define.
///
/// Deliberately separate from [AppConfig]: that one points at the Sopzy API and
/// can be re-pointed at runtime from the login screen. These point at the voice
/// platform instead (Voice-Agent-backend, port 8001 locally), which is a
/// different server with a different database, and they are not user-editable.
///
/// Two voice accounts live on that platform. The in-store one (tenantId/apiKey)
/// takes orders for whichever store is open. The discovery one
/// (discoveryTenantId/discoveryApiKey) runs on the home screen, before any store
/// is chosen, and only finds which nearby shops sell a dish. They are separate
/// accounts so the discovery agent never sees the ordering tools.
///
/// If a mode's values are missing that mode simply does not exist -- see
/// [isConfigured] and [isDiscoveryConfigured], which VoiceAgentLauncher checks
/// before rendering anything. A build made without these defines behaves
/// exactly like the app did before voice was added.
class VoiceConfig {
  /// The voice platform's WebSocket origin, e.g. ws://192.168.1.5:8001
  static const String baseUrl = String.fromEnvironment('VOICE_BASE_URL');
  static const String tenantId = String.fromEnvironment('VOICE_TENANT_ID');
  static const String apiKey = String.fromEnvironment('VOICE_API_KEY');
  static const String discoveryTenantId =
      String.fromEnvironment('VOICE_DISCOVERY_TENANT_ID');
  static const String discoveryApiKey =
      String.fromEnvironment('VOICE_DISCOVERY_API_KEY');

  static bool get isConfigured =>
      baseUrl.isNotEmpty && tenantId.isNotEmpty && apiKey.isNotEmpty;

  static bool get isDiscoveryConfigured =>
      baseUrl.isNotEmpty &&
      discoveryTenantId.isNotEmpty &&
      discoveryApiKey.isNotEmpty;

  /// The token endpoint is plain HTTP on the same host as the WebSocket.
  static String get httpBase {
    var u = baseUrl.trim();
    while (u.endsWith('/')) {
      u = u.substring(0, u.length - 1);
    }
    if (u.startsWith('wss://')) return 'https://${u.substring(6)}';
    if (u.startsWith('ws://')) return 'http://${u.substring(5)}';
    return u;
  }

  /// The host the app was told to use, borrowed when the server hands back a
  /// LiveKit URL that calls itself localhost. See
  /// VoiceTokenDataSource.resolveLivekitUrl.
  static String? get host {
    try {
      return Uri.parse(httpBase).host;
    } catch (_) {
      return null;
    }
  }
}
