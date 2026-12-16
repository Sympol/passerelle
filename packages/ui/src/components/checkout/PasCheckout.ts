import { LitElement, nothing } from 'lit';
import { defineOnce } from '../../internal/define.js';
import { base } from '../../internal/styles.js';
import { type CheckoutTransaction, toCheckoutUiModel } from './checkoutMapper.js';
import { checkoutLayout } from './primitives/checkoutPrimitive.js';
import { checkoutStyles } from './variants/checkout.styles.js';
import { checkoutPayment } from './variants/checkoutVariants.js';

/**
 * What a customer sees while paying: the amount first, who receives it, then what to do on
 * their phone. It never asks for a PIN: on mobile money the PIN is typed on the phone only,
 * and a web page that asks for it teaches people to fall for phishing.
 *
 * French by default; `lang="en"` for English.
 *
 * @slot actions - buttons placed under the instructions (the simulator puts approve and decline here)
 * @slot note - a line at the bottom
 * @fires pas-resend - the customer asks for a new request on their phone (when `resendable`)
 */
export class PasCheckout extends LitElement {
  static override properties = {
    transaction: { attribute: false },
    merchant: {},
    lang: {},
    resendable: { type: Boolean },
    flat: { type: Boolean, reflect: true },
    marks: {},
    now: { state: true },
  };
  static override styles = [base, checkoutLayout, checkoutStyles];
  declare transaction: CheckoutTransaction | null;
  declare merchant: string;
  declare lang: string;
  declare resendable: boolean;
  /** No own background: for use inside a sheet or a page that already provides one. */
  declare flat: boolean;
  /** `neutral`: Passerelle's marks instead of the operators' logos. */
  declare marks: 'logos' | 'neutral';
  declare now: number;
  private ticker: ReturnType<typeof setInterval> | undefined;

  constructor() {
    super();
    this.transaction = null;
    this.merchant = '';
    this.lang = 'fr';
    this.resendable = false;
    this.marks = 'logos';
    this.flat = false;
    this.now = Date.now();
  }

  override updated() {
    const counting = this.transaction?.status === 'pending' && !!this.transaction.expires_at;
    if (counting && !this.ticker) this.ticker = setInterval(() => (this.now = Date.now()), 1000);
    if (!counting && this.ticker) this.stop();
  }

  override disconnectedCallback() {
    this.stop();
    super.disconnectedCallback();
  }

  private stop() {
    clearInterval(this.ticker);
    this.ticker = undefined;
  }

  private resend() {
    this.dispatchEvent(new CustomEvent('pas-resend', { bubbles: true, composed: true }));
  }

  override render() {
    return this.transaction ? checkoutPayment(toCheckoutUiModel(this.transaction, this), () => this.resend()) : nothing;
  }
}

defineOnce('pas-checkout', PasCheckout);
