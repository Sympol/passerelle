import '../../../l10n/passerelle_localizations.dart';
import '../../../money.dart';
import '../../../payment.dart';
import '../../../phone.dart';
import 'payment_sheet_controller.dart';
import 'payment_sheet_ui_state.dart';

/// Words and formats the sheet's state for the screen. Pure: the same input gives the same output.
///
/// [canOpenOperator] is false when the app cannot open the operator's page or app: the sheet
/// then does not offer to.
PaymentSheetUiState presentPaymentSheet(
  SheetState state,
  Checkout checkout,
  PasserelleLocalizations l, {
  bool canOpenOperator = true,
}) {
  final french = l.localeName.startsWith('fr');
  final figures = Money.formatAmount(checkout.amount, checkout.currency, french: french);
  final unit = Money.currencyLabel(checkout.currency);
  final header = SheetHeaderUiModel(
    caption: l.paying,
    merchant: checkout.merchant,
    amountFigures: figures,
    amountUnit: unit,
    amountAccessibilityLabel: '$figures $unit',
  );
  return switch (state) {
    Entering() => _entry(
      header,
      checkout,
      l,
      state.operator,
      state.digits,
      state.error,
      busy: false,
      total: '$figures $unit',
    ),
    Sending() => _entry(header, checkout, l, state.operator, state.digits, null, busy: true, total: '$figures $unit'),
    Waiting() => _waiting(header, state, l, canOpenOperator),
    Done() => _done(header, state.payment, l),
  };
}

SheetEntryUiState _entry(
  SheetHeaderUiModel header,
  Checkout checkout,
  PasserelleLocalizations l,
  Operator? operator,
  String digits,
  String? error, {
  required bool busy,
  required String total,
}) {
  final country = checkout.country;
  final several = checkout.operators.length > 1;
  final selected = operator == null ? -1 : checkout.operators.indexOf(operator);
  return SheetEntryUiState(
    header: header,
    operatorsLabel: several ? l.payWith : null,
    operators: [for (final op in checkout.operators) SheetOperatorUiModel(name: op.displayName, brand: brandOf(op))],
    selectedOperator: selected < 0 ? null : selected,
    phone: SheetPhoneUiModel(
      label: l.phoneLabel,
      prefix: '+${country.callingCode}',
      digits: digits,
      groups: country.groups,
      hint: l.phoneHint,
      accessibilityLabel: l.phoneAccessibility(country.callingCode),
      error: error == null ? null : (error == genericError ? l.errorGeneric : error),
    ),
    payLabel: busy ? l.sending : l.pay(total),
    canPay: !busy && operator != null && Phone.isComplete(digits, country),
    cancelLabel: l.cancel,
    busy: busy,
    pinNotice: l.neverPin,
  );
}

SheetWaitingUiState _waiting(SheetHeaderUiModel header, Waiting state, PasserelleLocalizations l, bool canOpen) {
  final p = state.payment;
  // Non-breaking spaces keep the masked number on one line.
  final phone = p.phone.replaceAll(' ', ' ');
  final left = state.secondsLeft;
  if (p.status == PaymentStatus.unconfirmed) {
    // No countdown and no way to pay again: paying twice could charge the customer twice.
    return SheetWaitingUiState(
      header: header,
      title: l.statusUnconfirmed,
      instructions: l.detailUnconfirmed,
      expiry: null,
      offline: state.offline ? l.offline : null,
      openOperatorLabel: null,
      checkAgainLabel: l.checkAgain,
      cancelLabel: l.close,
    );
  }
  return SheetWaitingUiState(
    header: header,
    title: l.statusPending,
    instructions: switch (p.operator) {
      Operator.mtnMomo => l.instructionsMtnMomo(phone),
      Operator.orangeMoney => l.instructionsOrangeMoney,
      Operator.wave => l.instructionsWave,
      Operator.mpesa => l.instructionsMpesa(phone),
      _ => l.instructionsDefault(phone),
    },
    expiry: left == null ? null : l.expiresIn('${left ~/ 60}:${(left % 60).toString().padLeft(2, '0')}'),
    offline: state.offline ? l.offline : null,
    openOperatorLabel: canOpen && p.redirectUrl != null && p.operator != null
        ? l.openOperator(p.operator!.displayName)
        : null,
    checkAgainLabel: l.checkAgain,
    cancelLabel: l.cancel,
  );
}

SheetDoneUiState _done(SheetHeaderUiModel header, Payment p, PasserelleLocalizations l) {
  final outcome = switch (p.status) {
    PaymentStatus.succeeded => SheetOutcome.paid,
    PaymentStatus.expired => SheetOutcome.expired,
    _ => SheetOutcome.failed,
  };
  final reason = switch (p.failureCode) {
    'insufficient_funds' => l.failureInsufficientFunds,
    'rejected_by_user' => l.failureRejectedByUser,
    'invalid_account' => l.failureInvalidAccount,
    'limit_exceeded' => l.failureLimitExceeded,
    _ => null,
  };
  return SheetDoneUiState(
    header: header,
    outcome: outcome,
    title: switch (outcome) {
      SheetOutcome.paid => l.statusSucceeded,
      SheetOutcome.failed => l.statusFailed,
      SheetOutcome.expired => l.statusExpired,
    },
    detail: switch (outcome) {
      SheetOutcome.paid => l.detailSucceeded,
      SheetOutcome.expired => l.detailExpired,
      SheetOutcome.failed => [?reason, l.detailFailed].join(' '),
    },
    summary: [
      if (p.reference != null) SheetSummaryLineUiModel(label: l.reference, value: p.reference!, isNumber: true),
      if (p.operator != null) SheetSummaryLineUiModel(label: l.summaryOperator, value: p.operator!.displayName),
      if (p.phone.trim().isNotEmpty) SheetSummaryLineUiModel(label: l.summaryNumber, value: p.phone, isNumber: true),
    ],
    primaryLabel: outcome == SheetOutcome.paid ? l.close : l.retry,
    closeLabel: outcome == SheetOutcome.paid ? null : l.close,
  );
}

SheetOperatorBrand brandOf(Operator op) => switch (op) {
  Operator.mtnMomo => SheetOperatorBrand.mtnMomo,
  Operator.orangeMoney => SheetOperatorBrand.orangeMoney,
  Operator.wave => SheetOperatorBrand.wave,
  Operator.mpesa => SheetOperatorBrand.mpesa,
  Operator.airtelMoney => SheetOperatorBrand.airtelMoney,
  Operator.moovMoney => SheetOperatorBrand.moovMoney,
};
