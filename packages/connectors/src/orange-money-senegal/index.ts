import type { Connector, ConnectorRequest, ConnectorResult } from '@nativia/passerelle-core';
import type { Currency } from '@nativia/passerelle-core';
import { ConnectorError } from '@nativia/passerelle-core';
import { linkFrom, send, TokenCache, unexpected } from '../http.js';

/**
 * Orange Money Senegal, QR Code API (Orange Sonatel). Status: experimental.
 * The customer opens `next_action.url` on their phone: it launches Max it, Orange's app.
 * Free sandbox at https://developer.orange-sonatel.com (see docs/connectors/orange-money-senegal.md).
 */
export interface OrangeMoneySenegalConfig {
  clientId: string;
  clientSecret: string;
  /** 6 digits, given by Orange. Check it: a wrong code is not refused when the payment is created. */
  merchantCode: string;
  /** Shown to the customer. Orange takes 30 characters, the rest is cut. */
  merchantName: string;
  environment: 'sandbox' | 'production';
  /** Where the app sends the customer after a payment. */
  successUrl?: string;
  /** Where the app sends the customer after a cancellation. */
  cancelUrl?: string;
  baseUrl?: string;
  fetch?: typeof fetch;
}

interface Attempt {
  transactionId: string;
  reference?: string;
  amount?: { value: number; unit: string };
  status: string;
  statusReason?: string;
  createdAt?: string;
}

const FINAL = ['SUCCESS', 'CANCELLED', 'FAILED', 'REJECTED'];
const DEFAULT_VALIDITY_MS = 300_000;
/** A customer who opened the link at the last second may still be typing their code. */
const GRACE_MS = 300_000;
const DAY_MS = 86_400_000;

/** Orange answers HTTP 500 above 30 characters, counted once `&`, `<`, `>` and `"` are escaped. */
function nameFrom(name: string): string {
  let out = '';
  let length = 0;
  for (const char of name.normalize('NFC').trim()) {
    length += { '&': 5, '<': 4, '>': 4, '"': 6 }[char] ?? char.length;
    if (length > 30) break;
    out += char;
  }
  return out.trim();
}

export class OrangeMoneySenegalConnector implements Connector {
  readonly operator = 'orange_money' as const;
  readonly name: string;
  readonly livemode: boolean;
  readonly currencies: readonly Currency[] = ['XOF'];
  readonly supportsPayouts = false;
  /** A second call makes a second link, but the customer only ever gets the last one. */
  readonly idempotentInitiate = true;
  private readonly baseUrl: string;
  private readonly http: typeof fetch;
  private readonly tokens = new TokenCache();

  constructor(private readonly config: OrangeMoneySenegalConfig) {
    this.livemode = config.environment === 'production';
    this.name = this.livemode ? 'Orange Money (SN)' : 'Orange Money (SN, sandbox)';
    const host = this.livemode ? 'https://api.orange-sonatel.com' : 'https://api.sandbox.orange-sonatel.com';
    this.baseUrl = (config.baseUrl ?? host).replace(/\/$/, '');
    this.http = config.fetch ?? fetch;
  }

  async initiate(request: ConnectorRequest): Promise<ConnectorResult> {
    const payer = /^\+221(\d{9})$/.exec(request.phone)?.[1];
    if (!payer) throw new ConnectorError('Orange Money Senegal needs a Senegalese number (+221 and 9 digits)', false);
    const { successUrl, cancelUrl } = this.config;
    const res = await this.call('POST', '/api/eWallet/v4/qrcode', {
      code: this.config.merchantCode,
      name: nameFrom(this.config.merchantName),
      amount: { value: request.amount, unit: request.currency },
      reference: request.id,
      // The link dies when Passerelle stops waiting, so it cannot be paid days later.
      validity: Math.min(Math.max(Math.floor((endOf(request) - Date.now()) / 1000), 1), DAY_MS / 1000),
      restrictions: { isSingleUse: true, payerMsisdn: payer },
      ...(successUrl ? { callbackSuccessUrl: successUrl } : {}),
      ...(cancelUrl ? { callbackCancelUrl: cancelUrl } : {}),
    });
    if (!res.ok) throw await unexpected('Orange Money Senegal', res, 'qrcode');
    const qr = await linkFrom<{ qrId: string; deepLink: string }>('Orange Money Senegal', res, 'deepLink');
    return { operatorReference: qr.qrId, status: 'pending', redirectUrl: qr.deepLink };
  }

  async getStatus(request: ConnectorRequest, operatorReference: string): Promise<ConnectorResult> {
    return this.outcome(request, operatorReference, await this.attempts(request));
  }

  async findByRequestId(request: ConnectorRequest): Promise<ConnectorResult | null> {
    const attempts = await this.attempts(request);
    // Nobody received the link, so with no attempt there is nothing left to pay.
    return attempts[0] ? this.outcome(request, attempts[0].transactionId, attempts) : null;
  }

  /** The payments made with our reference, newest first. Orange has none until the customer pays. */
  private async attempts(request: ConnectorRequest): Promise<Attempt[]> {
    const query = new URLSearchParams({ reference: request.id, size: '100', fromDateTime: new Date(endOf(request) - DAY_MS).toISOString() });
    const res = await this.call('GET', `/api/eWallet/v1/transactions?${query}`);
    if (!res.ok) throw await unexpected('Orange Money Senegal', res, 'status');
    const list = (await res.json()) as Attempt[];
    return list.filter((a) => a.reference === request.id).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  }

  private outcome(request: ConnectorRequest, operatorReference: string, attempts: Attempt[]): ConnectorResult {
    const paid = attempts.filter((a) => a.status === 'SUCCESS');
    if (paid.some((a) => a.amount?.unit === request.currency && a.amount.value >= request.amount)) return { operatorReference, status: 'succeeded' };
    // A refused attempt is not the end: the customer can open the link again until it dies.
    const over = request.expiresAt !== undefined && Date.now() > endOf(request) + GRACE_MS;
    if (!over || attempts.some((a) => !FINAL.includes(a.status))) return { operatorReference, status: 'pending' };
    if (paid[0]) {
      const { value, unit } = paid[0].amount ?? {};
      const failureMessage = `Orange Money reports ${value} ${unit}, expected ${request.amount} ${request.currency}`;
      return { operatorReference, status: 'failed', failureCode: 'operator_error', failureMessage };
    }
    const last = attempts[0];
    if (!last) return { operatorReference, status: 'expired', failureCode: 'timeout', failureMessage: 'The link expired before the customer paid' };
    return {
      operatorReference,
      status: 'failed',
      failureCode: last.status === 'FAILED' ? 'operator_error' : 'rejected_by_user',
      failureMessage: last.statusReason || `Orange Money answered ${last.status}`,
    };
  }

  private async call(method: 'GET' | 'POST', path: string, body?: unknown): Promise<Response> {
    const token = await this.tokens.get(async () => {
      const res = await send(this.http, `${this.baseUrl}/oauth/v1/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: new URLSearchParams({ client_id: this.config.clientId, client_secret: this.config.clientSecret, grant_type: 'client_credentials' }).toString(),
      });
      if (!res.ok) throw await unexpected('Orange Money Senegal', res, 'token');
      const t = (await res.json()) as { access_token: string; expires_in: number };
      return { value: t.access_token, expiresInSeconds: Number(t.expires_in) || 300 };
    });
    return send(this.http, `${this.baseUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  }
}

/** When the link dies. */
function endOf(request: ConnectorRequest): number {
  return request.expiresAt ? Date.parse(request.expiresAt) : Date.now() + DEFAULT_VALIDITY_MS;
}
