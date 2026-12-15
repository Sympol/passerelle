import 'package:flutter_test/flutter_test.dart';
import 'package:passerelle/passerelle.dart';

import 'fake_backend.dart';

const checkout = Checkout(amount: 15000, currency: 'XAF', merchant: 'Boutique Akwa', reference: 'CMD-1042');

void main() {
  group('Money', () {
    test('formats amounts the way customers read them', () {
      expect(Money.formatAmount(15000, 'XAF', french: true), '15 000');
      expect(Money.formatAmount(150000, 'KES', french: true), '1 500,00');
      expect(Money.formatAmount(150000, 'KES', french: false), '1,500.00');
      expect(Money.formatAmount(-5, 'USD', french: false), '-0.05');
      expect(Money.currencyLabel('xof'), 'FCFA');
    });
  });

  group('Phone', () {
    test('keeps national digits, drops the calling code and the Kenyan trunk zero', () {
      expect(Phone.digits('+237 6 70 00 00 00', Country.cameroon), '670000000');
      expect(Phone.digits('0712345678', Country.kenya), '712345678');
      expect(Phone.digits('6700000001234', Country.cameroon), '670000000');
    });

    test('groups digits and detects operators by prefix', () {
      expect(Phone.format('670000000', Country.cameroon), '6 70 00 00 00');
      expect(Phone.format('0701020304', Country.ivoryCoast), '07 01 02 03 04');
      expect(Phone.detectOperator('670', Country.cameroon), Operator.mtnMomo);
      expect(Phone.detectOperator('655', Country.cameroon), Operator.orangeMoney);
      expect(Phone.detectOperator('07', Country.ivoryCoast), Operator.orangeMoney);
      expect(Phone.detectOperator('712', Country.kenya), isNull);
    });
  });

  group('Payment', () {
    test('reads the JSON Passerelle returns', () {
      final p = Payment.fromJson({
        'id': 'pay_1',
        'amount': 15000,
        'currency': 'XAF',
        'operator': 'wave',
        'phone': '+221 7•• ••• •00',
        'status': 'pending',
        'failure_code': null,
        'next_action': {'type': 'redirect', 'url': 'https://pay.wave.com/x'},
        'expires_at': '2026-12-15T09:05:00.000Z',
      });
      expect(p.operator, Operator.wave);
      expect(p.redirectUrl, 'https://pay.wave.com/x');
      expect(p.expiresAt, DateTime.utc(2026, 12, 15, 9, 5));
    });
  });

  group('PaymentSheetController', () {
    PaymentSheetController make(FakeBackend backend) =>
        PaymentSheetController(checkout: checkout, backend: backend, firstPoll: Duration.zero, maxPoll: Duration.zero);

    test('detects the operator, then pays and follows the payment to the end', () async {
      final backend = FakeBackend(reads: [payment(PaymentStatus.pending), payment(PaymentStatus.succeeded)]);
      final c = make(backend);
      expect(c.canPay, isFalse);
      c.typeNumber('6 70 00 00 00');
      expect((c.state as Entering).operator, Operator.mtnMomo);
      expect(c.canPay, isTrue);
      await c.pay();
      expect(backend.requests.single.phone, '+237670000000');
      expect(backend.requests.single.operator, Operator.mtnMomo);
      expect(backend.requests.single.reference, 'CMD-1042');
      expect((c.state as Done).payment.status, PaymentStatus.succeeded);
    });

    test('a failed creation goes back to the form with the number kept', () async {
      final c = make(FakeBackend(created: const PaymentException('HTTP 502')));
      c.typeNumber('690000000');
      await c.pay();
      final s = c.state as Entering;
      expect(s.digits, '690000000');
      expect(s.error, genericError);
    });

    test('a failed status read is shown as offline, never as a failure', () async {
      final backend = FakeBackend(
        reads: [
          const PaymentException('timeout'),
          payment(PaymentStatus.failed, failureCode: 'insufficient_funds'),
        ],
      );
      final c = make(backend);
      final seen = <SheetState>[];
      c.addListener(() => seen.add(c.state));
      c.typeNumber('670000000');
      await c.pay();
      expect(seen.whereType<Waiting>().any((w) => w.offline), isTrue);
      expect((c.state as Done).payment.status, PaymentStatus.failed);
      c.retry();
      expect((c.state as Entering).digits, '670000000');
    });

    test('an unconfirmed payment is still followed until the operator answers', () async {
      final backend = FakeBackend(reads: [payment(PaymentStatus.unconfirmed), payment(PaymentStatus.succeeded)]);
      final c = make(backend);
      final seen = <SheetState>[];
      c.addListener(() => seen.add(c.state));
      c.typeNumber('670000000');
      await c.pay();
      expect(seen.whereType<Waiting>().any((w) => w.payment.status == PaymentStatus.unconfirmed), isTrue);
      expect((c.state as Done).payment.status, PaymentStatus.succeeded);
      expect(PaymentStatus.fromId('unconfirmed').isFinal, isFalse);
    });

    test('counts down to the expiry', () async {
      final now = DateTime.utc(2026, 12, 15, 9);
      final backend = FakeBackend(
        created: payment(PaymentStatus.pending, expiresAt: now.add(const Duration(minutes: 4))),
      );
      final c = PaymentSheetController(
        checkout: checkout,
        backend: backend,
        now: () => now,
        firstPoll: const Duration(hours: 1),
      );
      c.typeNumber('670000000');
      c.pay();
      await Future<void>.delayed(Duration.zero);
      expect((c.state as Waiting).secondsLeft, 240);
      c.dispose();
    });
  });
}
