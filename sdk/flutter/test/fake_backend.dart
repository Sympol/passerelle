import 'dart:collection';

import 'package:passerelle/passerelle.dart';

/// A backend that answers from a script: each status read takes the next payment.
class FakeBackend implements PaymentBackend {
  FakeBackend({this.created, Iterable<Object>? reads}) : reads = Queue.of(reads ?? const []);

  final Object? created;
  final Queue<Object> reads;
  final requests = <PaymentRequest>[];

  @override
  Future<Payment> createPayment(PaymentRequest request) async {
    requests.add(request);
    final c = created;
    if (c is PaymentException) throw c;
    return (c as Payment?) ?? payment(PaymentStatus.pending);
  }

  @override
  Future<Payment> getPayment(String id) async {
    if (reads.isEmpty) return payment(PaymentStatus.pending);
    final next = reads.removeFirst();
    if (next is PaymentException) throw next;
    return next as Payment;
  }
}

Payment payment(PaymentStatus status, {String? failureCode, Operator op = Operator.mtnMomo, DateTime? expiresAt}) =>
    Payment(
      id: 'pay_01JF8Z3K',
      amount: 15000,
      currency: 'XAF',
      operator: op,
      phone: '+237 6•• ••• •00',
      status: status,
      failureCode: failureCode,
      reference: 'CMD-1042',
      expiresAt: expiresAt,
    );
