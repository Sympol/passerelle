import type { Connector, ConnectorRequest, ConnectorResult } from '@nativia/passerelle-core';
import type { Currency } from '@nativia/passerelle-core';
import { ConnectorError, toWholeMajor } from '@nativia/passerelle-core';
import { linkFrom, send, TokenCache, unexpected } from '../http.js';

/**
 * Orange Money Web Payment API (Orange Developer). Status: experimental.
 * The customer confirms on the Orange page given in `next_action.url`.
 * Sandbox ("dev") access is for Orange Money merchants (see docs/connectors/orange-money.md).
 */
export interface OrangeMoneyConfig {
  /** The "Authorization header" value of your Orange Developer app, without the "Basic " prefix. */
  authorization: string;
  merchantKey: string;
  /** Country code used in the API path, e.g. `cm`, `ci`, `sn`, `ml`, or `dev` for the sandbox. */
  country: string;
  returnUrl: string;
  cancelUrl: string;
  /** Orange requires a notification URL. Passerelle polls the status, so any valid URL works. */
  notifUrl: string;
  lang?: 'fr' | 'en';
  /** Name shown to the customer on the payment page. */
  merchantName?: string;
  currencies?: Currency[];
  baseUrl?: string;
  fetch?: typeof fetch;
}

const DEFAULT_CURRENCY: Record<string, Currency> = {
  cm: 'XAF',
  ci: 'XOF',
  sn: 'XOF',
  ml: 'XOF',
  bf: 'XOF',
  ne: 'XOF',
  gn: 'GNF',
  cd: 'CDF',
};

export class OrangeMoneyConnector implements Connector {
  readonly operator = 'orange_money' as const;
  readonly livemode: boolean;
  readonly name: string;
  readonly currencies: readonly Currency[];
  readonly supportsPayouts = false;
  private readonly baseUrl: string;
  private readonly http: typeof fetch;
  private readonly tokens = new TokenCache();

  constructor(private readonly config: OrangeMoneyConfig) {
    const dev = config.country === 'dev';
    this.livemode = !dev;
    this.name = dev ? 'Orange Money (sandbox)' : `Orange Money (${config.country.toUpperCase()})`;
    this.currencies = config.currencies ?? (dev ? ['XAF', 'XOF'] : [DEFAULT_CURRENCY[config.country] ?? 'XOF']);
    this.baseUrl = (config.baseUrl ?? 'https://api.orange.com').replace(/\/$/, '');
    this.http = config.fetch ?? fetch;
  }

  async initiate(request: ConnectorRequest): Promise<ConnectorResult> {
    const amount = toWholeMajor(request.amount, request.currency);
    if (amount === null) throw new ConnectorError(`Orange Money accepts whole ${request.currency} amounts only`, false);
    const res = await this.call('/webpayment', {
      merchant_key: this.config.merchantKey,
      // The sandbox only accepts its test currency "OUV".
      currency: this.config.country === 'dev' ? 'OUV' : request.currency,
      order_id: request.id,
      amount,
      return_url: this.config.returnUrl,
      cancel_url: this.config.cancelUrl,
      notif_url: this.config.notifUrl,
      lang: this.config.lang ?? 'fr',
      reference: this.config.merchantName ?? 'Passerelle',
    });
    if (res.status !== 201 && res.status !== 200) throw await unexpected('Orange Money', res, 'webpayment');
    const body = await linkFrom<{ pay_token: string; payment_url: string }>('Orange Money', res, 'payment_url');
    // The pay_token is what the status endpoint needs, so it is the operator reference.
    return { operatorReference: body.pay_token, status: 'pending', redirectUrl: body.payment_url };
  }

  async getStatus(request: ConnectorRequest, operatorReference: string): Promise<ConnectorResult> {
    const res = await this.call('/transactionstatus', { order_id: request.id, amount: toWholeMajor(request.amount, request.currency) ?? request.amount, pay_token: operatorReference });
    if (!res.ok) throw await unexpected('Orange Money', res, 'status');
    const body = (await res.json()) as { status?: string };
    switch ((body.status ?? '').toUpperCase()) {
      case 'SUCCESS':
        return { operatorReference, status: 'succeeded' };
      case 'FAILED':
        return {
          operatorReference,
          status: 'failed',
          failureCode: 'rejected_by_user',
          failureMessage: 'Payment failed or was cancelled on the Orange page',
        };
      case 'EXPIRED':
        return { operatorReference, status: 'expired', failureCode: 'timeout', failureMessage: 'Payment page expired' };
      default: // INITIATED, PENDING
        return { operatorReference, status: 'pending' };
    }
  }

  private async call(path: string, body: unknown) {
    const token = await this.tokens.get(async () => {
      const res = await send(this.http, `${this.baseUrl}/oauth/v3/token`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${this.config.authorization}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: 'grant_type=client_credentials',
      });
      if (res.status !== 200) throw await unexpected('Orange Money', res, 'token');
      const t = (await res.json()) as { access_token: string; expires_in: number | string };
      return { value: t.access_token, expiresInSeconds: Number(t.expires_in) || 3600 };
    });
    return send(this.http, `${this.baseUrl}/orange-money-webpay/${this.config.country}/v1${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
  }
}
