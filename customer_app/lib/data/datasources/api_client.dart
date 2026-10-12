import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../../core/config/app_config.dart';
import '../../core/error/failures.dart';

class ApiClient {
  String? _token;
  String? _refreshToken;
  bool _refreshing = false;

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    _token = prefs.getString('access_token');
    _refreshToken = prefs.getString('refresh_token');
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

  Future<void> setTokens({String? accessToken, String? refreshToken}) async {
    final prefs = await SharedPreferences.getInstance();
    _token = accessToken;
    _refreshToken = refreshToken;
    if (accessToken == null) {
      await prefs.remove('access_token');
    } else {
      await prefs.setString('access_token', accessToken);
    }
    if (refreshToken == null) {
      await prefs.remove('refresh_token');
    } else {
      await prefs.setString('refresh_token', refreshToken);
    }
  }

  String? get token => _token;
  bool get isAuthenticated => _token != null;

  Map<String, String> get _headers => {
    'Content-Type': 'application/json',
    if (_token != null) 'Authorization': 'Bearer $_token',
  };

  Future<dynamic> get(String path, {Map<String, String>? query}) async {
    return _send(path, () async {
      final uri = Uri.parse('${AppConfig.apiBaseUrl}$path').replace(queryParameters: query);
      return await http.get(uri, headers: _headers);
    });
  }

  Future<dynamic> post(String path, {dynamic body}) async {
    return _send(path, () async {
      final uri = Uri.parse('${AppConfig.apiBaseUrl}$path');
      return await http.post(uri, headers: _headers, body: jsonEncode(body));
    });
  }

  Future<dynamic> patch(String path, {dynamic body}) async {
    return _send(path, () async {
      final uri = Uri.parse('${AppConfig.apiBaseUrl}$path');
      return await http.patch(uri, headers: _headers, body: jsonEncode(body));
    });
  }

  Future<dynamic> delete(String path) async {
    return _send(path, () async {
      final uri = Uri.parse('${AppConfig.apiBaseUrl}$path');
      return await http.delete(uri, headers: _headers);
    });
  }

  Future<dynamic> _send(String path, Future<http.Response> Function() request) async {
    try {
      final response = await request();
      if (response.statusCode == 401 && await _tryRefresh(path)) {
        final retry = await request();
        return _handle(retry);
      }
      return _handle(response);
    } on Failure {
      rethrow;
    } catch (e) {
      throw NetworkFailure('Cannot connect to server. Please check your connection.');
    }
  }

  /// Short key dead? Swap with long key once and retry. Like Swiggy.
  /// Returns true when swap worked and caller should retry.
  Future<bool> _tryRefresh(String failedPath) async {
    if (_refreshing) return false;
    if (failedPath == '/customer/refresh') return false;
    if (_refreshToken == null || _refreshToken!.isEmpty) return false;
    _refreshing = true;
    try {
      final uri = Uri.parse('${AppConfig.apiBaseUrl}/customer/refresh');
      final response = await http.post(
        uri,
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({'refresh_token': _refreshToken}),
      );
      if (response.statusCode >= 200 && response.statusCode < 300 && response.body.isNotEmpty) {
        final data = jsonDecode(response.body) as Map<String, dynamic>;
        await setTokens(
          accessToken: data['access_token'] as String?,
          refreshToken: data['refresh_token'] as String?,
        );
        return _token != null;
      }
      // Long key also dead: full logout state. Next app open asks login.
      await setTokens(accessToken: null, refreshToken: null);
      return false;
    } catch (_) {
      return false;
    } finally {
      _refreshing = false;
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
