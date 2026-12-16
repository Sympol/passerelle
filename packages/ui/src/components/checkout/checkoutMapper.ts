import { formatPhone } from '../../internal/format.js';
import { COPY, lang } from '../../internal/i18n.js';
import { operatorInfo } from '../../internal/operators.js';
import type { CheckoutUiModel } from './models/checkoutUiModel.js';

export interface CheckoutTransaction {
  id: string;
  operator: string;
  amount: number;
  currency: string;
  /** E.164 numbers are grouped for reading; anything else (a masked number) is shown as given. */
  phone: string;
  reference: string | null;
  status: 'pending' | 'unconfirmed' | 'succeeded' | 'failed' | 'expired';
  /** ISO date. When set, a countdown is shown while pending. */
  expires_at?: string;
}

export interface CheckoutContext {
  merchant: string;
  lang: string;
  marks: 'logos' | 'neutral';
  resendable: boolean;
  /** Milliseconds since 1970, for the countdown. */
  now: number;
}

/** "3:57" left before `at`, never below "0:00". */
function remaining(at: string, now: number): string {
  const s = Math.max(0, Math.round((Date.parse(at) - now) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Only a pending payment asks the customer to act: the instructions, the countdown, the resend
 * button and the PIN warning are there then, and at no other time.
 */
export function toCheckoutUiModel(tx: CheckoutTransaction, context: CheckoutContext): CheckoutUiModel {
  const language = lang(context.lang);
  const t = COPY[language];
  const pending = tx.status === 'pending';
  return {
    kind: 'payment',
    lang: language,
    operator: tx.operator,
    marks: context.marks,
    merchant: context.merchant ? { caption: t.paying, name: context.merchant } : undefined,
    crossing: { state: tx.status, label: t.crossing[tx.status] },
    amount: tx.amount,
    currency: tx.currency,
    title: t.status[tx.status],
    instructions: pending ? (t.instructions[tx.operator] ?? t.instructions.default) : undefined,
    countdown: pending && tx.expires_at ? t.expiresIn(remaining(tx.expires_at, context.now)) : undefined,
    resendLabel: pending && context.resendable ? t.resend : undefined,
    rows: [
      { label: t.from, value: formatPhone(tx.phone), number: true },
      { label: t.reference, value: tx.reference ?? tx.id, number: true },
      { label: t.via, value: operatorInfo(tx.operator).name, number: false },
    ],
    safety: pending ? t.neverPin : undefined,
  };
}
