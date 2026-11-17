import 'package:shared_preferences/shared_preferences.dart';

/// App-wide food preference: veg only, non-veg only, or both.
/// Persisted so the choice survives restarts. Screens read it at build.
class VegPreference {
  static const _key = 'veg_pref';
  static const veg = 'veg';
  static const both = 'both';
  static const nonveg = 'nonveg';

  static String _value = both;

  static String get value => _value;

  /// Wire value for the API. Both means no param, keeping old responses.
  static String? get wire => _value == both ? null : _value;

  static Future<void> load() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString(_key);
    if (saved == veg || saved == nonveg || saved == both) {
      _value = saved!;
    }
  }

  static Future<void> set(String v) async {
    if (v != veg && v != nonveg && v != both) return;
    _value = v;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_key, v);
  }

  static bool matches(bool isVeg) {
    if (_value == veg) return isVeg;
    if (_value == nonveg) return !isVeg;
    return true;
  }
}
