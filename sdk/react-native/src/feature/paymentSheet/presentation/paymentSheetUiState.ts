import type { Operator } from '../../../payment.js';

/** Everything the payment sheet shows, already worded and formatted. The screen only lays it out. */
export interface SheetHeaderUiModel {
  readonly caption: string;
  readonly merchant: string;
  readonly amountFigures: string;
  readonly amountUnit: string;
  readonly amountAccessibilityLabel: string;
}

export interface SheetOperatorUiModel {
  readonly name: string;
  readonly brand: Operator;
}

export interface SheetPhoneUiModel {
  readonly label: string;
  readonly prefix: string;
  readonly digits: string;
  readonly groups: readonly number[];
  readonly hint: string;
  readonly accessibilityLabel: string;
  readonly error: string | null;
}

/** The customer chooses the operator and types the number. */
export interface SheetEntryUiState {
  readonly step: 'entry';
  readonly header: SheetHeaderUiModel;
  /** Null when there is only one operator: nothing to choose. */
  readonly operatorsLabel: string | null;
  readonly operators: readonly SheetOperatorUiModel[];
  readonly selectedOperator: number | null;
  readonly phone: SheetPhoneUiModel;
  readonly payLabel: string;
  readonly canPay: boolean;
  readonly cancelLabel: string;
  /** The request is on its way: nothing can be changed. */
  readonly busy: boolean;
  readonly pinNotice: string;
}

/** The customer confirms on their phone. */
export interface SheetWaitingUiState {
  readonly step: 'waiting';
  readonly header: SheetHeaderUiModel;
  readonly title: string;
  readonly instructions: string;
  readonly expiry: string | null;
  readonly offline: string | null;
  /** Set when the operator needs its own page or app (Wave, Orange Money). */
  readonly openOperatorLabel: string | null;
  readonly checkAgainLabel: string;
  readonly cancelLabel: string;
}

export type SheetOutcome = 'paid' | 'failed' | 'expired';

export interface SheetSummaryLineUiModel {
  readonly label: string;
  readonly value: string;
  readonly isNumber: boolean;
}

/** Paid, failed or expired. */
export interface SheetDoneUiState {
  readonly step: 'done';
  readonly header: SheetHeaderUiModel;
  readonly outcome: SheetOutcome;
  readonly title: string;
  readonly detail: string;
  readonly summary: readonly SheetSummaryLineUiModel[];
  /** "Close" when paid, "Try again" otherwise. */
  readonly primaryLabel: string;
  /** The second button, "Close", when the primary one is "Try again". */
  readonly closeLabel: string | null;
}

export type PaymentSheetUiState = SheetEntryUiState | SheetWaitingUiState | SheetDoneUiState;

/** What the customer did on the sheet. */
export type PaymentSheetEvent =
  | { readonly type: 'operatorSelected'; readonly index: number }
  | { readonly type: 'numberChanged'; readonly digits: string }
  | { readonly type: 'payClicked' | 'openOperatorClicked' | 'checkAgainClicked' | 'retryClicked' | 'closeClicked' };
