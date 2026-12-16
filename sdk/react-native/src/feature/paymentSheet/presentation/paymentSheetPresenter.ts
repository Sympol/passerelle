import { currencyLabel, formatAmount } from '../../../money.js';
import { OPERATOR_NAMES, type Operator, type Payment } from '../../../payment.js';
import { isCompleteNumber } from '../../../phone.js';
import { type PasserelleStrings, STRINGS } from '../../../strings.generated.js';
import { type Checkout, countryOf, GENERIC_ERROR, operatorsOf, type SheetState } from './paymentSheetController.js';
import type { PaymentSheetUiState, SheetDoneUiState, SheetEntryUiState, SheetHeaderUiModel, SheetOutcome, SheetWaitingUiState } from './paymentSheetUiState.js';

/** French for French speakers, English otherwise. */
export type SheetLocale = keyof typeof STRINGS;

/** Words and formats the sheet's state for the screen. Pure: the same input gives the same output. */
export function presentPaymentSheet(state: SheetState, checkout: Checkout, locale: SheetLocale): PaymentSheetUiState {
  const s = STRINGS[locale];
  const figures = formatAmount(checkout.amount, checkout.currency, locale === 'fr');
  const unit = currencyLabel(checkout.currency);
  const total = `${figures} ${unit}`;
  const header: SheetHeaderUiModel = {
    caption: s.paying,
    merchant: checkout.merchant,
    amountFigures: figures,
    amountUnit: unit,
    amountAccessibilityLabel: total,
  };
  switch (state.step) {
    case 'entering':
      return entry(header, checkout, s, total, state.operator, state.digits, state.error, false);
    case 'sending':
      return entry(header, checkout, s, total, state.operator, state.digits, null, true);
    case 'waiting':
      return waiting(header, state.payment, state.secondsLeft, state.offline, s);
    case 'done':
      return done(header, state.payment, s);
  }
}

function entry(
  header: SheetHeaderUiModel,
  checkout: Checkout,
  s: PasserelleStrings,
  total: string,
  operator: Operator | null,
  digits: string,
  error: string | null,
  busy: boolean,
): SheetEntryUiState {
  const country = countryOf(checkout);
  const operators = operatorsOf(checkout);
  const selected = operator ? operators.indexOf(operator) : -1;
  return {
    step: 'entry',
    header,
    operatorsLabel: operators.length > 1 ? s.payWith : null,
    operators: operators.map((brand) => ({ name: OPERATOR_NAMES[brand], brand })),
    selectedOperator: selected < 0 ? null : selected,
    phone: {
      label: s.phoneLabel,
      prefix: `+${country.callingCode}`,
      digits,
      groups: country.groups,
      hint: s.phoneHint,
      accessibilityLabel: s.phoneAccessibility(country.callingCode),
      error: error === GENERIC_ERROR ? s.errorGeneric : error,
    },
    payLabel: busy ? s.sending : s.pay(total),
    canPay: !busy && operator !== null && isCompleteNumber(digits, country),
    cancelLabel: s.cancel,
    busy,
    pinNotice: s.neverPin,
  };
}

function instructions(p: Payment, s: PasserelleStrings): string {
  // Non-breaking spaces keep the masked number on one line.
  const phone = p.phone.replace(/ /g, ' ');
  switch (p.operator) {
    case 'mtn_momo':
      return s.instructionsMtnMomo(phone);
    case 'orange_money':
      return s.instructionsOrangeMoney;
    case 'wave':
      return s.instructionsWave;
    case 'mpesa':
      return s.instructionsMpesa(phone);
    default:
      return s.instructionsDefault(phone);
  }
}

function waiting(header: SheetHeaderUiModel, p: Payment, left: number | null, offline: boolean, s: PasserelleStrings): SheetWaitingUiState {
  const base = { step: 'waiting', header, offline: offline ? s.offline : null, checkAgainLabel: s.checkAgain } as const;
  if (p.status === 'unconfirmed') {
    // No countdown and no way to pay again: paying twice could charge the customer twice.
    return { ...base, title: s.statusUnconfirmed, instructions: s.detailUnconfirmed, expiry: null, openOperatorLabel: null, cancelLabel: s.close };
  }
  return {
    ...base,
    title: s.statusPending,
    instructions: instructions(p, s),
    expiry: left === null ? null : s.expiresIn(`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`),
    openOperatorLabel: p.redirectUrl && p.operator ? s.openOperator(OPERATOR_NAMES[p.operator]) : null,
    cancelLabel: s.cancel,
  };
}

function failureReason(code: string | null | undefined, s: PasserelleStrings): string | null {
  switch (code) {
    case 'insufficient_funds':
      return s.failureInsufficientFunds;
    case 'rejected_by_user':
      return s.failureRejectedByUser;
    case 'invalid_account':
      return s.failureInvalidAccount;
    case 'limit_exceeded':
      return s.failureLimitExceeded;
    default:
      return null;
  }
}

function done(header: SheetHeaderUiModel, p: Payment, s: PasserelleStrings): SheetDoneUiState {
  const outcome: SheetOutcome = p.status === 'succeeded' ? 'paid' : p.status === 'expired' ? 'expired' : 'failed';
  const words = {
    paid: { title: s.statusSucceeded, detail: s.detailSucceeded },
    failed: { title: s.statusFailed, detail: [failureReason(p.failureCode, s), s.detailFailed].filter(Boolean).join(' ') },
    expired: { title: s.statusExpired, detail: s.detailExpired },
  }[outcome];
  return {
    step: 'done',
    header,
    outcome,
    ...words,
    summary: [
      ...(p.reference ? [{ label: s.reference, value: p.reference, isNumber: true }] : []),
      ...(p.operator ? [{ label: s.summaryOperator, value: OPERATOR_NAMES[p.operator], isNumber: false }] : []),
      ...(p.phone.trim() ? [{ label: s.summaryNumber, value: p.phone, isNumber: true }] : []),
    ],
    primaryLabel: outcome === 'paid' ? s.close : s.retry,
    closeLabel: outcome === 'paid' ? null : s.close,
  };
}
