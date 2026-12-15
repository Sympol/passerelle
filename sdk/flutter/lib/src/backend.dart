import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

import 'payment.dart';

/// Where the sheet creates payments and reads their status.
///
/// The app never holds the Passerelle secret key: it asks **your** backend to create the
/// payment, and your backend calls `POST /v1/payments` with the key. Implement this to plug in
/// your own API client, or use [HttpPaymentBackend].
abstract interface class PaymentBackend {
  Future<Payment> createPayment(PaymentRequest request);

  Future<Payment> getPayment(String id);
}

/// A ready made [PaymentBackend] over HTTP.
///
/// - Creation: `POST createUrl` with `{"amount", "currency", "phone", "operator", "reference"}`.
///   Your endpoint checks the order, calls Passerelle with its secret key and returns the
///   payment JSON as Passerelle sent it.
/// - Status: `GET {passerelleUrl}/v1/checkout/{id}`, the public view Passerelle serves without
///   any key (amount, status, masked number). Pass [statusUrl] to read it from your backend.
class HttpPaymentBackend implements PaymentBackend {
  HttpPaymentBackend({
    required this.createUrl,
    this.passerelleUrl,
    this.statusUrl,
    this.headers,
    http.Client? client,
    this.timeout = const Duration(seconds: 20),
  }) : assert(passerelleUrl != null || statusUrl != null, 'Give passerelleUrl or statusUrl'),
       _client = client ?? http.Client();

  final Uri createUrl;
  final Uri? passerelleUrl;
  final Uri Function(String id)? statusUrl;

  /// Called before each request, e.g. to add your user's session token.
  final FutureOr<Map<String, String>> Function()? headers;
  final Duration timeout;
  final http.Client _client;

  @override
  Future<Payment> createPayment(PaymentRequest request) => _send('POST', createUrl, jsonEncode(request.toJson()));

  @override
  Future<Payment> getPayment(String id) {
    final url = statusUrl?.call(id) ?? passerelleUrl!.resolve('v1/checkout/${Uri.encodeComponent(id)}');
    return _send('GET', url, null);
  }

  Future<Payment> _send(String method, Uri url, String? body) async {
    final http.Response res;
    try {
      final req = http.Request(method, url)
        ..headers['Accept'] = 'application/json'
        ..headers.addAll(await headers?.call() ?? const {});
      if (body != null) {
        req.headers['Content-Type'] = 'application/json';
        req.body = body;
      }
      res = await http.Response.fromStream(await _client.send(req).timeout(timeout));
    } on TimeoutException {
      throw const PaymentException('Network timeout');
    } on http.ClientException catch (e) {
      throw PaymentException('Network error: ${e.message}');
    }
    final text = utf8.decode(res.bodyBytes);
    if (res.statusCode < 200 || res.statusCode > 299) {
      String? message;
      try {
        message = ((jsonDecode(text) as Map)['error'] as Map?)?['message'] as String?;
      } catch (_) {}
      throw PaymentException(
        'HTTP ${res.statusCode}: ${message ?? (text.length > 200 ? text.substring(0, 200) : text)}',
        retryable: res.statusCode >= 500 || res.statusCode == 429,
      );
    }
    try {
      return Payment.fromJson(jsonDecode(text) as Map<String, dynamic>);
    } catch (e) {
      throw PaymentException('Unexpected response: $e', retryable: false);
    }
  }
}
