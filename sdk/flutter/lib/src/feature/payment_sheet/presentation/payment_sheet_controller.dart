import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';

import '../../../backend.dart';
import '../../../payment.dart';
import '../../../phone.dart';

/// What the merchant asks for. The customer only chooses the operator and types the number.
class Checkout {
  const Checkout({
    required this.amount,
    required this.currency,
    required this.merchant,
    this.reference,
    this.country = Country.cameroon,
    List<Operator>? operators,
  }) : _operators = operators;

  final int amount;
  final String currency;
  final String merchant;
  final String? reference;
  final Country country;
  final List<Operator>? _operators;

  List<Operator> get operators => _operators ?? country.operators;
}

/// Every screen the sheet can show.
sealed class SheetState {
  const SheetState();
}

final class Entering extends SheetState {
  const Entering({this.operator, this.digits = '', this.error});

  final Operator? operator;
  final String digits;

  /// Shown under the number field when the last attempt failed before reaching the phone.
  /// [genericError] stands for the sheet's own message.
  final String? error;
}

final class Sending extends SheetState {
  const Sending(this.operator, this.digits);
  final Operator operator;
  final String digits;
}

final class Waiting extends SheetState {
  const Waiting(this.payment, {this.secondsLeft, this.offline = false});

  final Payment payment;
  final int? secondsLeft;

  /// `true` while the status could not be read: the sheet says so and keeps trying.
  final bool offline;
}

final class Done extends SheetState {
  const Done(this.payment);
  final Payment payment;
}

const genericError = 'generic';

/// The sheet's logic, without any UI: create the payment, follow it until a final status, and
/// survive slow or flaky networks (a failed status read is retried, never shown as a failure).
class PaymentSheetController extends ChangeNotifier {
  PaymentSheetController({
    required this.checkout,
    required PaymentBackend backend,
    DateTime Function()? now,
    this.firstPoll = const Duration(seconds: 1),
    this.maxPoll = const Duration(seconds: 5),
  }) : _backend = backend,
       _now = now ?? DateTime.now,
       _state = Entering(operator: checkout.operators.length == 1 ? checkout.operators.single : null);

  final Checkout checkout;
  final PaymentBackend _backend;
  final DateTime Function() _now;
  final Duration firstPoll;
  final Duration maxPoll;

  SheetState _state;
  SheetState get state => _state;

  int _run = 0;
  String _lastDigits = '';
  bool _disposed = false;

  void _set(SheetState s) {
    if (_disposed) return;
    _state = s;
    notifyListeners();
  }

  /// The payment once it was created, even if the customer leaves before the end.
  Payment? get payment => switch (_state) {
    Waiting(:final payment) => payment,
    Done(:final payment) => payment,
    _ => null,
  };

  void selectOperator(Operator operator) {
    final s = _state;
    if (s is! Entering) return;
    _set(Entering(operator: operator, digits: s.digits));
  }

  void typeNumber(String input) {
    final s = _state;
    if (s is! Entering) return;
    final digits = Phone.digits(input, checkout.country);
    final detected = Phone.detectOperator(digits, checkout.country);
    final usable = detected != null && checkout.operators.contains(detected) ? detected : null;
    _set(Entering(operator: usable ?? s.operator, digits: digits));
  }

  bool get canPay {
    final s = _state;
    return s is Entering && s.operator != null && Phone.isComplete(s.digits, checkout.country);
  }

  Future<void> pay() async {
    final s = _state;
    if (s is! Entering || !canPay) return;
    final operator = s.operator!;
    final run = ++_run;
    _lastDigits = s.digits;
    _set(Sending(operator, s.digits));
    final Payment created;
    try {
      created = await _backend.createPayment(
        PaymentRequest(
          amount: checkout.amount,
          currency: checkout.currency,
          phone: Phone.e164(s.digits, checkout.country),
          operator: operator,
          reference: checkout.reference,
        ),
      );
    } on PaymentException catch (e) {
      if (run == _run) _set(Entering(operator: operator, digits: s.digits, error: e.customerMessage ?? genericError));
      return;
    }
    if (run == _run) await _follow(created, run);
  }

  /// After a failure or an expiry: back to the form, number kept, to send a new request.
  void retry() {
    final s = _state;
    if (s is! Done || s.payment.status == PaymentStatus.succeeded) return;
    _set(Entering(operator: s.payment.operator, digits: _lastDigits));
  }

  /// Asks for the status right now, e.g. when the customer comes back from the operator app.
  Future<void> refreshNow() async {
    final s = _state;
    if (s is! Waiting) return;
    await _follow(s.payment, ++_run, immediately: true);
  }

  /// Stops following the payment. The sheet calls it when it closes.
  void stop() => _run++;

  Future<void> _follow(Payment initial, int run, {bool immediately = false}) async {
    var payment = initial;
    var interval = immediately ? Duration.zero : firstPoll;
    _set(Waiting(payment, secondsLeft: _secondsLeft(payment)));
    while (run == _run && !payment.status.isFinal) {
      await Future<void>.delayed(interval);
      if (run != _run) return;
      try {
        payment = await _backend.getPayment(payment.id);
        if (run != _run) return;
        _set(Waiting(payment, secondsLeft: _secondsLeft(payment)));
      } on PaymentException {
        if (run != _run) return;
        _set(Waiting(payment, secondsLeft: _secondsLeft(payment), offline: true));
      }
      final next = (interval == Duration.zero ? firstPoll : interval) * 1.5;
      interval = Duration(milliseconds: math.min(next.inMilliseconds, maxPoll.inMilliseconds));
    }
    if (run == _run) _set(Done(payment));
  }

  int? _secondsLeft(Payment p) {
    final at = p.expiresAt;
    if (at == null) return null;
    return math.max(0, at.difference(_now()).inSeconds);
  }

  @override
  void dispose() {
    _run++;
    _disposed = true;
    super.dispose();
  }
}
