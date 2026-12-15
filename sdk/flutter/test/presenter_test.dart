import 'dart:ui';

import 'package:flutter_test/flutter_test.dart';
import 'package:passerelle/passerelle.dart';
import 'package:passerelle/src/feature/payment_sheet/ui/mapper/payment_sheet_component_mapper.dart';

import 'fake_backend.dart';

final fr = lookupPasserelleLocalizations(const Locale('fr'));
final en = lookupPasserelleLocalizations(const Locale('en'));
const checkout = Checkout(amount: 15000, currency: 'XAF', merchant: 'Boutique Akwa', reference: 'CMD-1042');

void main() {
  group('presentPaymentSheet', () {
    test('header: merchant and amount, worded for the locale', () {
      final s = presentPaymentSheet(const Entering(), checkout, fr);
      expect(s.header.caption, 'Paiement à');
      expect(s.header.amountFigures, '15 000');
      expect(s.header.amountUnit, 'FCFA');
      expect(presentPaymentSheet(const Entering(), checkout, en).header.caption, 'Paying');
    });

    test('entry: operators to choose, pay disabled until the number is complete', () {
      final s = presentPaymentSheet(const Entering(digits: '67000'), checkout, fr) as SheetEntryUiState;
      expect(s.operatorsLabel, 'Payer avec');
      expect(s.operators.map((o) => o.brand), [SheetOperatorBrand.mtnMomo, SheetOperatorBrand.orangeMoney]);
      expect(s.selectedOperator, isNull);
      expect(s.canPay, isFalse);
      expect(s.payLabel, 'Payer 15 000 FCFA');
      expect(s.phone.prefix, '+237');
      expect(s.phone.groups, [1, 2, 2, 2, 2]);
      final ready =
          presentPaymentSheet(const Entering(operator: Operator.mtnMomo, digits: '670000000'), checkout, fr)
              as SheetEntryUiState;
      expect(ready.selectedOperator, 0);
      expect(ready.canPay, isTrue);
    });

    test('entry: a single operator needs no choice', () {
      const one = Checkout(amount: 100, currency: 'XAF', merchant: 'M', operators: [Operator.mtnMomo]);
      final s = presentPaymentSheet(const Entering(operator: Operator.mtnMomo), one, fr) as SheetEntryUiState;
      expect(s.operatorsLabel, isNull);
    });

    test('entry: the generic error and a message from the backend', () {
      final g = presentPaymentSheet(const Entering(error: genericError), checkout, fr) as SheetEntryUiState;
      expect(g.phone.error, startsWith('La demande n’a pas pu partir'));
      final m = presentPaymentSheet(const Entering(error: 'Numéro bloqué'), checkout, fr) as SheetEntryUiState;
      expect(m.phone.error, 'Numéro bloqué');
    });

    test('sending: busy, nothing can change', () {
      final s = presentPaymentSheet(const Sending(Operator.mtnMomo, '670000000'), checkout, en) as SheetEntryUiState;
      expect(s.busy, isTrue);
      expect(s.canPay, isFalse);
      expect(s.payLabel, 'Sending the request…');
    });

    test('waiting: instructions per operator, countdown, offline note', () {
      final s =
          presentPaymentSheet(Waiting(payment(PaymentStatus.pending), secondsLeft: 237, offline: true), checkout, fr)
              as SheetWaitingUiState;
      expect(s.instructions, contains('MoMo'));
      expect(s.instructions, contains('+237 6••'));
      expect(s.expiry, 'Expire dans 3:57');
      expect(s.offline, isNotNull);
      expect(s.openOperatorLabel, isNull);
    });

    test('unconfirmed: no countdown, no way to pay again, a close button', () {
      final s =
          presentPaymentSheet(Waiting(payment(PaymentStatus.unconfirmed), secondsLeft: 0), checkout, fr)
              as SheetWaitingUiState;
      expect(s.title, fr.statusUnconfirmed);
      expect(s.instructions, contains('Ne payez pas une seconde fois'));
      expect(s.expiry, isNull);
      expect(s.openOperatorLabel, isNull);
      expect(s.cancelLabel, fr.close);
      expect(s.checkAgainLabel, fr.checkAgain);
    });

    test('waiting: offers to open the operator only when the app can', () {
      final wave = Payment(
        id: 'pay_1',
        amount: 100,
        currency: 'XOF',
        operator: Operator.wave,
        phone: '',
        status: PaymentStatus.pending,
        redirectUrl: 'https://pay.wave.com/x',
      );
      final s = presentPaymentSheet(Waiting(wave), checkout, en) as SheetWaitingUiState;
      expect(s.openOperatorLabel, 'Open Wave');
      final no = presentPaymentSheet(Waiting(wave), checkout, en, canOpenOperator: false) as SheetWaitingUiState;
      expect(no.openOperatorLabel, isNull);
    });

    test('done: paid, failed with its reason, expired', () {
      final paid = presentPaymentSheet(Done(payment(PaymentStatus.succeeded)), checkout, fr) as SheetDoneUiState;
      expect(paid.outcome, SheetOutcome.paid);
      expect(paid.primaryLabel, 'Fermer');
      expect(paid.closeLabel, isNull);
      expect(paid.summary.map((l) => l.label), ['Référence', 'Opérateur', 'Numéro']);
      expect(paid.summary.first.isNumber, isTrue);

      final failed =
          presentPaymentSheet(Done(payment(PaymentStatus.failed, failureCode: 'insufficient_funds')), checkout, fr)
              as SheetDoneUiState;
      expect(failed.outcome, SheetOutcome.failed);
      expect(failed.detail, 'Le solde est insuffisant. Aucun argent n’a été débité. Vous pouvez réessayer.');
      expect(failed.primaryLabel, 'Réessayer');
      expect(failed.closeLabel, 'Fermer');

      final expired = presentPaymentSheet(Done(payment(PaymentStatus.expired)), checkout, en) as SheetDoneUiState;
      expect(expired.outcome, SheetOutcome.expired);
      expect(expired.title, 'The request expired');
    });
  });

  group('component mapper', () {
    test('entry maps to the design system models', () {
      final s =
          presentPaymentSheet(const Entering(operator: Operator.orangeMoney, digits: '690000000'), checkout, fr)
              as SheetEntryUiState;
      final choice = s.toOperatorChoice(PasserelleOperatorMarks.logos) as GridOperatorChoiceUiModel;
      expect(choice.selectedIndex, 1);
      expect(choice.options[1].mark, isA<LogoOperatorMarkUiModel>());
      expect(choice.options[1].mark.brand, PasOperatorBrand.orangeMoney);
      final neutral = s.toOperatorChoice(PasserelleOperatorMarks.neutral) as GridOperatorChoiceUiModel;
      expect((neutral.options[0].mark as NeutralOperatorMarkUiModel).raised, isTrue);
      expect((neutral.options[1].mark as NeutralOperatorMarkUiModel).raised, isFalse);
      expect(s.toPayButton(), isA<PrimaryButtonUiModel>().having((b) => b.enabled, 'enabled', true));
      expect(s.toCancelButton(), isA<SecondaryButtonUiModel>());
      final field = s.toPhoneField() as NationalPhoneFieldUiModel;
      expect(field.prefix, '+237');
      expect(field.error, isNull);
    });

    test('busy entry disables the choice, the field and both buttons', () {
      final s = presentPaymentSheet(const Sending(Operator.mtnMomo, '670000000'), checkout, fr) as SheetEntryUiState;
      expect((s.toOperatorChoice(PasserelleOperatorMarks.logos) as GridOperatorChoiceUiModel).enabled, isFalse);
      expect((s.toPhoneField() as NationalPhoneFieldUiModel).enabled, isFalse);
      expect(s.toPayButton().enabled, isFalse);
      expect(s.toCancelButton().enabled, isFalse);
    });

    test('outcomes map to the crossing states', () {
      PasCrossingState of(PaymentStatus status) =>
          ((presentPaymentSheet(Done(payment(status)), checkout, fr) as SheetDoneUiState).toCrossing()
                  as StatusCrossingUiModel)
              .state;
      expect(of(PaymentStatus.succeeded), PasCrossingState.joined);
      expect(of(PaymentStatus.failed), PasCrossingState.parted);
      expect(of(PaymentStatus.expired), PasCrossingState.faded);
    });

    test('waiting maps the optional parts only when present', () {
      final bare = presentPaymentSheet(Waiting(payment(PaymentStatus.pending)), checkout, fr) as SheetWaitingUiState;
      expect(bare.toExpiry(), isNull);
      expect(bare.toOffline(), isNull);
      expect(bare.toOpenOperatorButton(), isNull);
      expect(bare.toCancelButton(), isA<QuietButtonUiModel>());
      final full =
          presentPaymentSheet(Waiting(payment(PaymentStatus.pending), secondsLeft: 60, offline: true), checkout, fr)
              as SheetWaitingUiState;
      expect((full.toExpiry() as TextBadgeUiModel).text, 'Expire dans 1:00');
      expect(full.toOffline(), isNotNull);
    });

    test('summary values read as numbers or words', () {
      final s = presentPaymentSheet(Done(payment(PaymentStatus.succeeded)), checkout, fr) as SheetDoneUiState;
      final rows = (s.toSummary() as ReceiptSummaryUiModel).rows;
      expect(rows.map((r) => r.style), [PasSummaryValue.number, PasSummaryValue.strong, PasSummaryValue.number]);
    });
  });
}
