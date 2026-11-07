import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:sopzy_customer/presentation/blocs/voice/voice_bloc.dart';

/// The agent publishes every tool result to the call's data channel. These
/// messages are copied from a real local run against Sopzy's
/// /voice-agent/discover/dish (2026-11-04), so the parser is tested against the
/// shape the platform actually sends, not a guess at it.
List<int> _msg(Map<String, dynamic> m) => utf8.encode(jsonEncode(m));

final _realResult = {
  'type': 'debug',
  'event': 'tool_result',
  'function': 'find_dish_nearby',
  'result': {
    'dish': 'biriyani',
    'found': 2,
    'shops': [
      {
        'store_id': 'arsath-shop',
        'name': 'Arsath Shop',
        'distance_km': 0.1,
        'order_count': 3,
        'cheapest': 100,
        'items': ['Chiken Biriyani'],
      },
      {
        'store_id': 'my-test-store',
        'name': 'My Test Store',
        'distance_km': 8.9,
        'order_count': 0,
        'cheapest': 150,
        'items': ['Veg Biriyani'],
      },
    ],
    'success': true,
    '_response_time_ms': 41,
  },
};

void main() {
  group('DiscoveredShop.fromToolResult', () {
    test('reads the shops, in the order the agent spoke them', () {
      final shops = DiscoveredShop.fromToolResult(_msg(_realResult))!;
      expect(shops.map((s) => s.storeId), ['arsath-shop', 'my-test-store']);
      expect(shops.first.name, 'Arsath Shop');
      expect(shops.first.distanceKm, 0.1);
      expect(shops.first.orderCount, 3);
      expect(shops.first.cheapest, 100);
      expect(shops.first.items, ['Chiken Biriyani']);
    });

    test('keeps a null distance (no location) instead of inventing one', () {
      final noLocation = jsonDecode(jsonEncode(_realResult)) as Map<String, dynamic>;
      for (final s in noLocation['result']['shops'] as List) {
        (s as Map)['distance_km'] = null;
      }
      final shops = DiscoveredShop.fromToolResult(_msg(noLocation))!;
      expect(shops.every((s) => s.distanceKm == null), isTrue);
    });

    test('an empty search is an empty list, which clears the cards', () {
      final none = {
        ..._realResult,
        'result': {'dish': 'pizza', 'found': 0, 'shops': [], 'success': true},
      };
      expect(DiscoveredShop.fromToolResult(_msg(none)), isEmpty);
    });

    test('ignores other tools, e.g. an in-store menu lookup', () {
      final menu = {..._realResult, 'function': 'check_menu'};
      expect(DiscoveredShop.fromToolResult(_msg(menu)), isNull);
    });

    test('ignores the tool_call message that precedes every result', () {
      final call = {
        'type': 'debug',
        'event': 'tool_call',
        'function': 'find_dish_nearby',
        'args': {'dish': 'biriyani'},
      };
      expect(DiscoveredShop.fromToolResult(_msg(call)), isNull);
    });

    test('ignores a failed lookup that has no shops', () {
      final failed = {
        'type': 'debug',
        'event': 'tool_result',
        'function': 'find_dish_nearby',
        'error': 'timeout',
      };
      expect(DiscoveredShop.fromToolResult(_msg(failed)), isNull);
    });

    test('ignores bytes that are not JSON', () {
      expect(DiscoveredShop.fromToolResult(utf8.encode('not json')), isNull);
      expect(DiscoveredShop.fromToolResult([0xff, 0xfe]), isNull);
    });

    test('drops an entry without a slug, since its card could not open', () {
      final broken = jsonDecode(jsonEncode(_realResult)) as Map<String, dynamic>;
      (broken['result']['shops'] as List).first.remove('store_id');
      final shops = DiscoveredShop.fromToolResult(_msg(broken))!;
      expect(shops.map((s) => s.storeId), ['my-test-store']);
    });
  });
}
