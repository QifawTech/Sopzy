import 'package:flutter_test/flutter_test.dart';
import 'package:sopzy_customer/data/datasources/voice_token_datasource.dart';

/// These depend on VOICE_BASE_URL being defined, so run them with:
///
///   flutter test --dart-define=VOICE_BASE_URL=ws://192.168.1.5:8001
///
/// The rewrite is not hypothetical: the running platform really does answer the
/// token call with ws://localhost:7880, which on a phone points at the phone.
void main() {
  group('resolveLivekitUrl', () {
    test('rewrites a localhost host to the configured host, keeping the port', () {
      expect(
        VoiceTokenDataSource.resolveLivekitUrl('ws://localhost:7880'),
        'ws://192.168.1.5:7880',
      );
    });

    test('rewrites 127.0.0.1 the same way', () {
      expect(
        VoiceTokenDataSource.resolveLivekitUrl('ws://127.0.0.1:7880'),
        'ws://192.168.1.5:7880',
      );
    });

    test('leaves a real host alone', () {
      expect(
        VoiceTokenDataSource.resolveLivekitUrl('wss://voice.sopzy.in:443'),
        'wss://voice.sopzy.in:443',
      );
    });

    test('leaves a LAN host alone', () {
      expect(
        VoiceTokenDataSource.resolveLivekitUrl('ws://192.168.1.9:7880'),
        'ws://192.168.1.9:7880',
      );
    });

    test('does not crash on an unparseable url', () {
      expect(
        VoiceTokenDataSource.resolveLivekitUrl('not a url'),
        'not a url',
      );
    });
  });
}
