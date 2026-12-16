import type { PaymentBackend } from '../../../backend.js';
import { isFinal, type Operator, type Payment, PaymentError } from '../../../payment.js';
import { COUNTRIES, type Country, detectOperator, isCompleteNumber, nationalDigits, toE164 } from '../../../phone.js';

/** What the merchant asks for. The customer only chooses the operator and types the number. */
export interface Checkout {
  /** Integer in the currency's minor unit (ISO 4217). */
  readonly amount: number;
  readonly currency: string;
  readonly merchant: string;
  readonly reference?: string;
  /** Picks the phone format and the default operators. Cameroon by default. */
  readonly country?: Country;
  readonly operators?: readonly Operator[];
}

export const countryOf = (checkout: Checkout): Country => checkout.country ?? COUNTRIES.cameroon;
export const operatorsOf = (checkout: Checkout): readonly Operator[] => checkout.operators ?? countryOf(checkout).operators;

/** Stands for the sheet's own message in an `entering` state. */
export const GENERIC_ERROR = 'generic';

/** Every step the sheet can be at. */
export type SheetState =
  | {
      readonly step: 'entering';
      readonly operator: Operator | null;
      readonly digits: string;
      /** Shown under the number field when the last attempt failed before reaching the phone. */
      readonly error: string | null;
    }
  | { readonly step: 'sending'; readonly operator: Operator; readonly digits: string }
  | {
      readonly step: 'waiting';
      readonly payment: Payment;
      readonly secondsLeft: number | null;
      /** `true` while the status could not be read: the sheet says so and keeps trying. */
      readonly offline: boolean;
    }
  | { readonly step: 'done'; readonly payment: Payment };

export interface PaymentSheetControllerOptions {
  readonly checkout: Checkout;
  readonly backend: PaymentBackend;
  readonly now?: () => number;
  readonly firstPollMs?: number;
  readonly maxPollMs?: number;
}

/**
 * The sheet's logic, without any UI: create the payment, follow it until a final status, and
 * survive slow or flaky networks (a failed status read is retried, never shown as a failure).
 */
export class PaymentSheetController {
  readonly checkout: Checkout;
  private readonly backend: PaymentBackend;
  private readonly now: () => number;
  private readonly firstPollMs: number;
  private readonly maxPollMs: number;
  private readonly listeners = new Set<() => void>();
  private state: SheetState;
  /** Each request or follow-up has its own number: a newer one silences the older. */
  private run = 0;
  private lastDigits = '';

  constructor({ checkout, backend, now = Date.now, firstPollMs = 1000, maxPollMs = 5000 }: PaymentSheetControllerOptions) {
    this.checkout = checkout;
    this.backend = backend;
    this.now = now;
    this.firstPollMs = firstPollMs;
    this.maxPollMs = maxPollMs;
    const operators = operatorsOf(checkout);
    this.state = { step: 'entering', operator: operators.length === 1 ? operators[0]! : null, digits: '', error: null };
  }

  /** For `useSyncExternalStore`, with {@link getState}. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getState = (): SheetState => this.state;

  private set(state: SheetState): void {
    this.state = state;
    for (const listener of this.listeners) listener();
  }

  /** The payment once it was created, even if the customer leaves before the end. */
  get payment(): Payment | null {
    return this.state.step === 'waiting' || this.state.step === 'done' ? this.state.payment : null;
  }

  selectOperator(operator: Operator): void {
    const s = this.state;
    if (s.step === 'entering') this.set({ ...s, operator, error: null });
  }

  typeNumber(input: string): void {
    const s = this.state;
    if (s.step !== 'entering') return;
    const digits = nationalDigits(input, countryOf(this.checkout));
    const detected = detectOperator(digits, countryOf(this.checkout));
    const usable = detected && operatorsOf(this.checkout).includes(detected) ? detected : s.operator;
    this.set({ step: 'entering', operator: usable, digits, error: null });
  }

  async pay(): Promise<void> {
    const s = this.state;
    const country = countryOf(this.checkout);
    if (s.step !== 'entering' || !s.operator || !isCompleteNumber(s.digits, country)) return;
    const { operator, digits } = s;
    const run = ++this.run;
    this.lastDigits = digits;
    this.set({ step: 'sending', operator, digits });
    let created: Payment;
    try {
      const { amount, currency, reference } = this.checkout;
      created = await this.backend.createPayment({ amount, currency, phone: toE164(digits, country), operator, reference });
    } catch (e) {
      const error = (e instanceof PaymentError && e.customerMessage) || GENERIC_ERROR;
      if (run === this.run) this.set({ step: 'entering', operator, digits, error });
      return;
    }
    if (run === this.run) await this.follow(created, run, this.firstPollMs);
  }

  /** After a failure or an expiry: back to the form, number kept, to send a new request. */
  retry(): void {
    const s = this.state;
    if (s.step !== 'done' || s.payment.status === 'succeeded') return;
    this.set({ step: 'entering', operator: s.payment.operator, digits: this.lastDigits, error: null });
  }

  /** Asks for the status right now, e.g. when the customer comes back from the operator app. */
  async refreshNow(): Promise<void> {
    if (this.state.step === 'waiting') await this.follow(this.state.payment, ++this.run, 0);
  }

  /** Stops following the payment. The sheet calls it when it closes. */
  stop(): void {
    this.run++;
  }

  private async follow(payment: Payment, run: number, firstWaitMs: number): Promise<void> {
    let wait = firstWaitMs;
    this.setWaiting(payment, false);
    while (!isFinal(payment.status)) {
      await new Promise<void>((resolve) => setTimeout(() => resolve(), wait));
      if (run !== this.run) return;
      let offline = false;
      try {
        payment = await this.backend.getPayment(payment.id);
      } catch {
        offline = true;
      }
      if (run !== this.run) return;
      this.setWaiting(payment, offline);
      wait = Math.min((wait || this.firstPollMs) * 1.5, this.maxPollMs);
    }
    this.set({ step: 'done', payment });
  }

  private setWaiting(payment: Payment, offline: boolean): void {
    const secondsLeft = payment.expiresAt ? Math.max(0, Math.floor((payment.expiresAt.getTime() - this.now()) / 1000)) : null;
    this.set({ step: 'waiting', payment, secondsLeft, offline });
  }
}
