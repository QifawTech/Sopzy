import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../../core/config/app_config.dart';
import '../../core/error/failures.dart';

class ApiClient {
  String? _token;

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    _token = prefs.getString('access_token');
  }

  Future<void> setToken(String? token) async {
    _token = token;
    final prefs = await SharedPreferences.getInstance();
    if (token == null) {
      await prefs.remove('access_token');
    } else {
      await prefs.setString('access_token', token);
    }
  }

  String? get token => _token;
  bool get isAuthenticated => _token != null;

  Map<String, String> get _headers => {
    'Content-Type': 'application/json',
    if (_token != null) 'Authorization': 'Bearer $_token',
  };

  Future<dynamic> get(String path, {Map<String, String>? query}) async {
    return _send(() async {
      final uri = Uri.parse('${AppConfig.apiBaseUrl}$path').replace(queryParameters: query);
      return await http.get(uri, headers: _headers);
    });
  }

  Future<dynamic> post(String path, {dynamic body}) async {
    return _send(() async {
      final uri = Uri.parse('${AppConfig.apiBaseUrl}$path');
      return await http.post(uri, headers: _headers, body: jsonEncode(body));
    });
  }

  Future<dynamic> _send(Future<http.Response> Function() request) async {
    try {
      final response = await request();
      return _handle(response);
    } on Failure {
      rethrow;
    } catch (e) {
      throw NetworkFailure('Cannot connect to server. Please check your connection.');
    }
  }

  dynamic _handle(http.Response response) {
    if (response.statusCode >= 200 && response.statusCode < 300) {
      if (response.body.isEmpty) return null;
      return jsonDecode(response.body);
    }
    String detail = 'Request failed';
    try {
      final body = jsonDecode(response.body);
      if (body is Map && body['detail'] != null) {
        detail = body['detail'].toString();
      }
    } catch (_) {}
    if (response.statusCode == 401) throw AuthFailure(detail);
    throw ServerFailure(detail);
  }
}
