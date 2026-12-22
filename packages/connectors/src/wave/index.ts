import type { Connector, ConnectorRequest, ConnectorResult } from '@nativia/passerelle-core';
import type { Currency, FailureCode } from '@nativia/passerelle-core';
import { toMajorString } from '@nativia/passerelle-core';
import { linkFrom, send, unexpected } from '../http.js';

/**
 * Wave Checkout API. Status: experimental.
 * The customer confirms by opening `next_action.url` (it launches the Wave app).
 * API keys come from the Wave Business portal (see docs/connectors/wave.md).
 */
export interface WaveConfig {
  apiKey: string;
  /** Where Wave sends the customer after a successful payment. */
  successUrl: string;
  /** Where Wave sends the customer after a failure or cancellation. */
  errorUrl: string;
  /** Only let the phone number of the request pay. Default true. */
  restrictPayerMobile?: boolean;
  currencies?: Currency[];
  baseUrl?: string;
  fetch?: typeof fetch;
}

interface CheckoutSession {
  id: string;
  wave_launch_url?: string;
  checkout_status?: 'open' | 'complete' | 'expired';
  payment_status?: 'processing' | 'cancelled' | 'succeeded';
  last_payment_error?: { code?: string; message?: string } | null;
}

const ERRORS: Record<string, FailureCode> = {
  'insufficient-funds': 'insufficient_funds',
  'blocked-account': 'invalid_account',
  'payer-mobile-mismatch': 'invalid_account',
  'kyb-limit-exceeded': 'limit_exceeded',
  'customer-age-limit-exceeded': 'limit_exceeded',
  'cross-border-payment-not-allowed': 'limit_exceeded',
  'payment-failure': 'operator_error',
};

export class WaveConnector implements Connector {
  readonly operator = 'wave' as const;
  readonly livemode = true;
  readonly name = 'Wave';
  readonly currencies: readonly Currency[];
  readonly supportsPayouts = false; // Payout API: on the roadmap
  /** Wave honors the Idempotency-Key header, set to our transaction id. */
  readonly idempotentInitiate = true;
  private readonly baseUrl: string;
  private readonly http: typeof fetch;

  constructor(private readonly config: WaveConfig) {
    this.currencies = config.currencies ?? ['XOF'];
    this.baseUrl = (config.baseUrl ?? 'https://api.wave.com').replace(/\/$/, '');
    this.http = config.fetch ?? fetch;
  }

  async initiate(request: ConnectorRequest): Promise<ConnectorResult> {
    const res = await send(this.http, `${this.baseUrl}/v1/checkout/sessions`, {
      method: 'POST',
      headers: { ...this.headers(), 'Content-Type': 'application/json', 'Idempotency-Key': request.id },
      body: JSON.stringify({
        amount: toMajorString(request.amount, request.currency),
        currency: request.currency,
        client_reference: request.id,
        success_url: this.config.successUrl,
        error_url: this.config.errorUrl,
        ...(this.config.restrictPayerMobile === false ? {} : { restrict_payer_mobile: request.phone }),
      }),
    });
    if (!res.ok) throw await unexpected('Wave', res, 'checkout');
    const session = await linkFrom<CheckoutSession>('Wave', res, 'wave_launch_url');
    return {
      operatorReference: session.id,
      status: 'pending',
      ...(session.wave_launch_url ? { redirectUrl: session.wave_launch_url } : {}),
    };
  }

  async getStatus(_request: ConnectorRequest, operatorReference: string): Promise<ConnectorResult> {
    const res = await send(this.http, `${this.baseUrl}/v1/checkout/sessions/${encodeURIComponent(operatorReference)}`, {
      method: 'GET',
      headers: this.headers(),
    });
    if (!res.ok) throw await unexpected('Wave', res, 'status');
    const s = (await res.json()) as CheckoutSession;
    if (s.payment_status === 'succeeded') return { operatorReference, status: 'succeeded' };
    const err = s.last_payment_error;
    if (s.checkout_status === 'expired')
      return { operatorReference, status: 'expired', failureCode: 'timeout', failureMessage: err?.message ?? 'Checkout session expired' };
    if (s.payment_status === 'cancelled')
      return {
        operatorReference,
        status: 'failed',
        failureCode: (err?.code && ERRORS[err.code]) || 'rejected_by_user',
        failureMessage: err?.message ?? 'Payment cancelled',
      };
    return { operatorReference, status: 'pending' };
  }

  private headers() {
    return { Authorization: `Bearer ${this.config.apiKey}` };
  }
}
