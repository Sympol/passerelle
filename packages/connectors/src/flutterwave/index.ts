import type { Connector, ConnectorRequest, ConnectorResult, Currency, FailureCode, Operator } from '@nativia/passerelle-core';
import { ConnectorError, toMajorString } from '@nativia/passerelle-core';
import { send, unexpected } from '../http.js';
import { type ConnectorRoute, connectorManifest } from '../registry.generated.js';

/**
 * Flutterwave mobile money (v3 direct charges). Status: experimental. Mobile money only, no cards.
 *
 * Flutterwave is an aggregator: one account reaches several operators. Passerelle routes by
 * operator, so you create one connector per operator you want Flutterwave to carry, with
 * `flutterwaveConnectors()`. The countries and operators come from design/connectors/connectors.json.
 * This is the reference aggregator connector: see docs/connectors/writing-an-aggregator-connector.md.
 */
export interface FlutterwaveConfig {
  /** `FLWSECK_TEST-...` for the test mode, `FLWSECK-...` for live. */
  secretKey: string;
  /** The operator this connector carries, e.g. `mtn_momo`. */
  operator: Operator;
  /** ISO 3166 alpha-2 country of your Flutterwave account, e.g. `CM`. */
  country: string;
  /**
   * Flutterwave requires an email on every charge, and Passerelle does not ask customers for one.
   * Give an address you own, e.g. `payments@example.com`.
   */
  customerEmail: string;
  /** Where Flutterwave sends the customer after an authorization page, in the countries that have one. */
  redirectUrl?: string;
  baseUrl?: string;
  fetch?: typeof fetch;
}

/** The charge type of each country (`/v3/charges?type=`). XAF and XOF countries share one. */
const CHARGE_TYPE: Record<string, string> = {
  CM: 'mobile_money_franco',
  CI: 'mobile_money_franco',
  SN: 'mobile_money_franco',
  ML: 'mobile_money_franco',
  GH: 'mobile_money_ghana',
  UG: 'mobile_money_uganda',
  RW: 'mobile_money_rwanda',
  ZM: 'mobile_money_zambia',
  KE: 'mpesa',
  TZ: 'mobile_money_tanzania',
};

/** Flutterwave's `network` value, for the countries where its documentation gives one. */
const NETWORK: Record<string, Partial<Record<Operator, string>>> = {
  CM: { mtn_momo: 'MTN', orange_money: 'ORANGEMONEY' },
  CI: { mtn_momo: 'MTN', orange_money: 'ORANGEMONEY', moov_money: 'MOOV' },
  SN: { orange_money: 'ORANGEMONEY' },
  GH: { mtn_momo: 'MTN', airtel_money: 'TIGO' },
  UG: { mtn_momo: 'MTN', airtel_money: 'AIRTEL' },
  RW: { mtn_momo: 'MTN', airtel_money: 'AIRTEL' },
  ZM: { mtn_momo: 'MTN', airtel_money: 'AIRTEL' },
  TZ: { airtel_money: 'AIRTEL', mpesa: 'VODACOM' },
};

/** What Flutterwave writes in `processor_response` when a charge fails, mapped to a FailureCode. */
const FAILURES: [RegExp, FailureCode][] = [
  [/insufficient|not enough|low balance/i, 'insufficient_funds'],
  [/cancel|declin|reject|denied|refused/i, 'rejected_by_user'],
  [/timeout|timed out|expired|no response/i, 'timeout'],
  [/limit|exceed/i, 'limit_exceeded'],
  [/invalid|not registered|unknown subscriber|wallet not found|not found/i, 'invalid_account'],
  [/unavailable|try again later|service down/i, 'operator_unavailable'],
];

export function failureCode(processorResponse: string | undefined): FailureCode {
  if (!processorResponse) return 'operator_error';
  return FAILURES.find(([re]) => re.test(processorResponse))?.[1] ?? 'operator_error';
}

interface FlwTransaction {
  id?: number | string;
  tx_ref?: string;
  status?: string;
  amount?: number;
  currency?: string;
  processor_response?: string;
}

interface FlwEnvelope<T> {
  status?: 'success' | 'error';
  message?: string;
  data?: T | null;
  /** The page the customer must open is in `redirect`, or in `redirect_url` for francophone charges. */
  meta?: { authorization?: { mode?: string; redirect?: string; redirect_url?: string | null } };
}

/** The route of the registry that carries `operator` in `country`, or an error that lists what exists. */
export function flutterwaveRoute(operator: Operator, country: string): ConnectorRoute & { country: string; currency: Currency } {
  const routes = connectorManifest('flutterwave')?.routes ?? [];
  const route = routes.find((r) => r.country === country.toUpperCase() && r.operators.includes(operator));
  if (!route?.country || !route.currency) {
    const known = routes.map((r) => `${r.country}: ${r.operators.join(', ')}`).join('; ');
    throw new Error(`Flutterwave does not carry ${operator} in ${country} in Passerelle's registry (${known})`);
  }
  return route as ConnectorRoute & { country: string; currency: Currency };
}

export class FlutterwaveConnector implements Connector {
  readonly operator: Operator;
  readonly name: string;
  readonly livemode: boolean;
  readonly currencies: readonly Currency[];
  readonly supportsPayouts = false;
  // No `idempotentInitiate`: Flutterwave does not promise to refuse a second charge with the same
  // tx_ref, so the engine never retries a failed initiation. Lost answers go to findByRequestId.
  private readonly country: string;
  private readonly baseUrl: string;
  private readonly http: typeof fetch;

  constructor(private readonly config: FlutterwaveConfig) {
    const route = flutterwaveRoute(config.operator, config.country);
    this.operator = config.operator;
    this.country = route.country;
    this.currencies = [route.currency];
    this.livemode = !config.secretKey.startsWith('FLWSECK_TEST');
    this.name = `${config.operator} via Flutterwave (${route.country})`;
    this.baseUrl = (config.baseUrl ?? 'https://api.flutterwave.com').replace(/\/$/, '');
    this.http = config.fetch ?? fetch;
  }

  async initiate(request: ConnectorRequest): Promise<ConnectorResult> {
    if (request.kind !== 'payment') throw new ConnectorError(`Flutterwave connector: ${request.kind} is not supported yet`, false);
    const type = CHARGE_TYPE[this.country];
    const network = NETWORK[this.country]?.[this.operator];
    const res = await send(this.http, `${this.baseUrl}/v3/charges?type=${type}`, {
      method: 'POST',
      headers: { ...this.headers(), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tx_ref: request.id,
        amount: toMajorString(request.amount, request.currency),
        currency: request.currency,
        email: this.config.customerEmail,
        phone_number: request.phone.replace(/^\+/, ''),
        ...(type === 'mobile_money_franco' ? { country: this.country } : {}),
        ...(network ? { network } : {}),
        // Orange Money Senegal has no prompt on the phone: ask for a link to the app, not a QR code.
        ...(this.country === 'SN' && this.operator === 'orange_money' ? { use_qr: false } : {}),
        ...(this.config.redirectUrl ? { redirect_url: this.config.redirectUrl } : {}),
        ...(request.reference ? { meta: { reference: request.reference } } : {}),
      }),
    });
    if (!res.ok) throw await unexpected('Flutterwave', res, 'charge', { movesMoney: true });
    const body = (await res.json()) as FlwEnvelope<FlwTransaction>;
    if (body.status !== 'success') throw new ConnectorError(`Flutterwave charge refused: ${body.message ?? 'no message'}`, false);
    const auth = body.meta?.authorization;
    const link = auth?.mode === 'callback' ? undefined : [auth?.redirect, auth?.redirect_url].find((url) => url && /^https?:\/\//i.test(url));
    const redirect = link ? { redirectUrl: link } : {};
    const operatorReference = body.data?.id != null ? String(body.data.id) : request.id;
    if (body.data?.status === 'failed') return this.failed(operatorReference, body.data);
    return { operatorReference, status: 'pending', ...redirect };
  }

  async getStatus(request: ConnectorRequest, operatorReference: string): Promise<ConnectorResult> {
    // Some charges (Ghana, Uganda...) only exist once the customer passed the authorization page:
    // until then Flutterwave knows no transaction, and the payment is still pending.
    return (await this.lookup(request)) ?? { operatorReference, status: 'pending' };
  }

  async findByRequestId(request: ConnectorRequest): Promise<ConnectorResult | null> {
    return this.lookup(request);
  }

  /** Looks the transaction up by our id (`tx_ref`). `null` when Flutterwave has none. */
  private async lookup(request: ConnectorRequest): Promise<ConnectorResult | null> {
    const url = `${this.baseUrl}/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(request.id)}`;
    const res = await send(this.http, url, { method: 'GET', headers: this.headers() });
    if (res.status === 404) return null;
    if (res.status === 400) {
      const text = await res.text();
      if (/no transaction/i.test(text)) return null;
      throw new ConnectorError(`Flutterwave status failed with HTTP 400 ${text.slice(0, 200)}`, false);
    }
    if (!res.ok) throw await unexpected('Flutterwave', res, 'status');
    const body = (await res.json()) as FlwEnvelope<FlwTransaction>;
    const tx = body.data;
    if (!tx) return null;
    const operatorReference = tx.id != null ? String(tx.id) : request.id;
    switch (tx.status) {
      case 'successful':
        return this.checkAmount(request, operatorReference, tx);
      case 'failed':
        return this.failed(operatorReference, tx);
      case 'cancelled':
        return { operatorReference, status: 'failed', failureCode: 'rejected_by_user', failureMessage: tx.processor_response ?? 'Payment cancelled' };
      default:
        // `pending`, or anything new: never guess a failure (ADR 0014).
        return { operatorReference, status: 'pending' };
    }
  }

  /** Flutterwave asks to check the amount and currency before giving value: a mismatch is not a payment. */
  private checkAmount(request: ConnectorRequest, operatorReference: string, tx: FlwTransaction): ConnectorResult {
    const expected = Number(toMajorString(request.amount, request.currency));
    if (tx.currency !== request.currency || typeof tx.amount !== 'number' || tx.amount < expected) {
      return {
        operatorReference,
        status: 'failed',
        failureCode: 'operator_error',
        failureMessage: `Flutterwave reports ${tx.amount} ${tx.currency}, expected ${expected} ${request.currency}`,
      };
    }
    return { operatorReference, status: 'succeeded' };
  }

  private failed(operatorReference: string, tx: FlwTransaction): ConnectorResult {
    return {
      operatorReference,
      status: 'failed',
      failureCode: failureCode(tx.processor_response),
      failureMessage: tx.processor_response ?? 'Payment failed',
    };
  }

  private headers() {
    return { Authorization: `Bearer ${this.config.secretKey}` };
  }
}

/**
 * One connector per operator, sharing one Flutterwave account. Without `operators`, every
 * operator the registry lists for the country.
 */
export function flutterwaveConnectors(config: Omit<FlutterwaveConfig, 'operator'> & { operators?: readonly Operator[] }): FlutterwaveConnector[] {
  const { operators, ...shared } = config;
  const country = shared.country.toUpperCase();
  const list =
    operators ??
    (connectorManifest('flutterwave')?.routes ?? []).filter((r) => r.country === country).flatMap((r) => r.operators);
  if (!list.length) throw new Error(`Flutterwave: no operator for ${country} in Passerelle's registry`);
  return list.map((operator) => new FlutterwaveConnector({ ...shared, operator }));
}
