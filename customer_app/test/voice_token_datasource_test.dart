import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:sopzy_customer/core/config/voice_config.dart';
import 'package:sopzy_customer/data/datasources/voice_token_datasource.dart';

/// These depend on the voice defines, so run them with:
///
///   flutter test --dart-define=VOICE_BASE_URL=ws://192.168.1.5:8001
///     --dart-define=VOICE_TENANT_ID=store-tenant
///     --dart-define=VOICE_API_KEY=store-key
///     --dart-define=VOICE_DISCOVERY_TENANT_ID=discovery-tenant
///     --dart-define=VOICE_DISCOVERY_API_KEY=discovery-key
///
/// The rewrite is not hypothetical: the running platform really does answer the
/// token call with ws://localhost:7880, which on a phone points at the phone.
void main() {
  group('fetchToken request', () {
    late http.Request sent;

    VoiceTokenDataSource capturing() => VoiceTokenDataSource(
          client: MockClient((req) async {
            sent = req;
            return http.Response(
              jsonEncode({
                'token': 't',
                'livekit_url': 'ws://192.168.1.5:7880',
                'room': 'r',
              }),
              200,
            );
          }),
        );

    test('in-store: in-store account, slug under both names, no context',
        () async {
      await capturing().fetchToken(slug: 'arsath-shop');
      final body = jsonDecode(sent.body) as Map<String, dynamic>;

      expect(sent.headers['X-Tenant-ID'], VoiceConfig.tenantId);
      expect(sent.headers['X-API-Key'], VoiceConfig.apiKey);
      expect(body['sub_tenant_id'], 'arsath-shop');
      expect(body['restaurant_id'], 'arsath-shop');
      expect(body.containsKey('context'), isFalse);
    });

    test('discovery: discovery account, context sent, NO slug', () async {
      await capturing().fetchToken(context: {
        'customer_name': 'Arsath',
        'lat': '13.08500',
        'lng': '80.21010',
      });
      final body = jsonDecode(sent.body) as Map<String, dynamic>;

      expect(sent.headers['X-Tenant-ID'], VoiceConfig.discoveryTenantId);
      expect(sent.headers['X-API-Key'], VoiceConfig.discoveryApiKey);
      // The discovery account is single-tenant: any slug is a 401.
      expect(body.containsKey('sub_tenant_id'), isFalse);
      expect(body.containsKey('restaurant_id'), isFalse);
      expect(body['context'], {
        'customer_name': 'Arsath',
        'lat': '13.08500',
        'lng': '80.21010',
      });
    });

    test('discovery: an empty context is left out entirely', () async {
      await capturing().fetchToken(context: {});
      final body = jsonDecode(sent.body) as Map<String, dynamic>;
      expect(body.containsKey('context'), isFalse);
    });

    test('an empty slug counts as discovery, not as a store', () async {
      await capturing().fetchToken(slug: '');
      final body = jsonDecode(sent.body) as Map<String, dynamic>;
      expect(sent.headers['X-Tenant-ID'], VoiceConfig.discoveryTenantId);
      expect(body.containsKey('sub_tenant_id'), isFalse);
    });
  });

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
