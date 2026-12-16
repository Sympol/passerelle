import { OPERATOR_NAMES, type Operator } from './operator.generated.js';

export { OPERATOR_NAMES, type Operator };

const STATUSES = ['pending', 'unconfirmed', 'succeeded', 'failed', 'expired'] as const;

/**
 * Lifecycle of a payment. `unconfirmed`: the delay passed and the operator has not said whether
 * money moved. It is not final, the answer can still come, and the customer must not pay again.
 */
export type PaymentStatus = (typeof STATUSES)[number];

export const isFinal = (status: PaymentStatus): boolean => status !== 'pending' && status !== 'unconfirmed';

/**
 * A payment as Passerelle describes it. Amounts are integers in the currency's minor unit
 * (ISO 4217): 15000 XAF is 15 000 FCFA, 50000 KES is 500.00 KES.
 */
export interface Payment {
  readonly id: string;
  readonly amount: number;
  readonly currency: string;
  readonly operator: Operator | null;
  /** Masked or full number, as your backend returns it. */
  readonly phone: string;
  readonly status: PaymentStatus;
  readonly failureCode?: string | null;
  readonly reference?: string | null;
  /** When the operator needs the customer to open a page or an app (Wave, Orange Money). */
  readonly redirectUrl?: string | null;
  /** After this instant a pending payment expires. */
  readonly expiresAt?: Date | null;
}

const OPERATORS = Object.keys(OPERATOR_NAMES) as Operator[];
const text = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/** Reads the JSON Passerelle returns (`POST /v1/payments`, `GET /v1/checkout/{id}`). */
export function paymentFromJson(json: unknown): Payment {
  const o = (json ?? {}) as Record<string, unknown>;
  const id = text(o.id);
  const currency = text(o.currency);
  if (!id || !currency || typeof o.amount !== 'number') throw new TypeError('Not a Passerelle payment: id, amount and currency are required');
  const expires = Date.parse(text(o.expires_at) ?? '');
  return {
    id,
    amount: o.amount,
    currency,
    operator: OPERATORS.find((id) => id === o.operator) ?? null,
    phone: text(o.phone) ?? '',
    status: STATUSES.find((s) => s === o.status) ?? 'pending',
    failureCode: text(o.failure_code),
    reference: text(o.reference),
    redirectUrl: text((o.next_action as { url?: unknown } | null | undefined)?.url),
    expiresAt: Number.isNaN(expires) ? null : new Date(expires),
  };
}

/** What the sheet asks your backend to create. */
export interface PaymentRequest {
  readonly amount: number;
  readonly currency: string;
  /** International format, e.g. +237670000000. */
  readonly phone: string;
  readonly operator: Operator;
  readonly reference?: string;
}

/** How the sheet ended. `cancelled`: closed before the end, with the payment if a request was sent. */
export type PaymentResult =
  | { readonly status: 'succeeded' | 'failed' | 'expired'; readonly payment: Payment }
  | { readonly status: 'cancelled'; readonly payment: Payment | null };

/** Thrown by a {@link PaymentBackend}. */
export class PaymentError extends Error {
  /** Shown to the customer instead of a generic message when set. */
  readonly customerMessage?: string;
  /** `true` when trying again may work (network, operator down). */
  readonly retryable: boolean;

  constructor(message: string, options: { customerMessage?: string; retryable?: boolean } = {}) {
    super(message);
    this.name = 'PaymentError';
    this.customerMessage = options.customerMessage;
    this.retryable = options.retryable ?? true;
  }
}
