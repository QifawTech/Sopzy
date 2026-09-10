import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../config/app_config.dart';

class ApiClient {
  String? _token;

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    _token = prefs.getString('delivery_access_token');
  }

  Future<void> setToken(String? token) async {
    _token = token;
    final prefs = await SharedPreferences.getInstance();
    if (token == null) {
      await prefs.remove('delivery_access_token');
    } else {
      await prefs.setString('delivery_access_token', token);
    }
  }

  String? get token => _token;
  bool get isAuthenticated => _token != null;

  Map<String, String> get _headers => {
    'Content-Type': 'application/json',
    if (_token != null) 'Authorization': 'Bearer $_token',
  };

  Future<dynamic> get(String path, {Map<String, String>? query}) async {
    final uri = Uri.parse('${AppConfig.apiBaseUrl}$path').replace(queryParameters: query);
    final response = await http.get(uri, headers: _headers);
    return _handle(response);
  }

  Future<dynamic> post(String path, {dynamic body}) async {
    final uri = Uri.parse('${AppConfig.apiBaseUrl}$path');
    debugPrint('[API] POST $uri body=$body');
    try {
      final response = await http.post(uri, headers: _headers, body: jsonEncode(body));
      debugPrint('[API] POST $path response status=${response.statusCode}');
      return _handle(response);
    } catch (e) {
      debugPrint('[API] POST $path error: $e');
      rethrow;
    }
  }

  dynamic _handle(http.Response response) {
    debugPrint('[API] Response status=${response.statusCode} body=${response.body}');
    if (response.statusCode >= 200 && response.statusCode < 300) {
      if (response.body.isEmpty) return null;
      return jsonDecode(response.body);
    }
    String detail = 'Request failed (${response.statusCode})';
    try {
      final body = jsonDecode(response.body);
      if (body is Map && body['detail'] != null) detail = body['detail'].toString();
    } catch (_) {}
    throw Exception(detail);
  }
}
