import type { Connector, ConnectorRequest, ConnectorResult, Currency, FailureCode, Operator } from '@nativia/passerelle-core';
import { ConnectorError, toMajorString } from '@nativia/passerelle-core';
import { send, unexpected } from '../http.js';
import { type ConnectorRoute, connectorManifest } from '../registry.generated.js';

/**
 * Paystack mobile money (Charge API with `mobile_money`, verification by reference). Status: experimental.
 * Mobile money only: no cards, no payouts, no refunds.
 *
 * Paystack is an aggregator: one account reaches several operators. Passerelle routes by operator, so
 * you create one connector per operator with `paystackConnectors()`. Countries and operators come from
 * design/connectors/connectors.json. See docs/connectors/writing-an-aggregator-connector.md.
 */
export interface PaystackConfig {
  /** `sk_test_...` for the test mode, `sk_live_...` for live. */
  secretKey: string;
  /** The operator this connector carries, e.g. `mtn_momo`. */
  operator: Operator;
  /** ISO 3166 alpha-2 country of your Paystack account, e.g. `GH`. */
  country: string;
  /**
   * Paystack requires an email on every charge, and Passerelle does not ask customers for one.
   * Give an address you own, e.g. `payments@example.com`.
   */
  customerEmail: string;
  baseUrl?: string;
  fetch?: typeof fetch;
}

/** Paystack's mobile money `provider` slug for each operator the registry lists. */
const PROVIDER: Record<string, Partial<Record<Operator, string>>> = {
  GH: { mtn_momo: 'mtn', airtel_money: 'atl' },
  KE: { mpesa: 'mpesa' },
};

/**
 * Paystack only allows letters, digits, `-`, `.` and `=` in a reference. Our ids look like `pay_01J...`:
 * every other character becomes `-`, so `pay_01J` is sent as `pay-01J`. Used both to create and to look up.
 */
export function paystackReference(requestId: string): string {
  return requestId.replace(/[^A-Za-z0-9.=-]/g, '-');
}

/**
 * The phone in the form Paystack's examples show: Ghana in local form (`0551234987`), Kenya with its
 * country code and `+` (`+254722000000`). Passerelle gives E.164 numbers.
 */
export function paystackPhone(phone: string, country: string): string {
  if (country === 'GH' && phone.startsWith('+233')) return `0${phone.slice(4)}`;
  return phone;
}

/** Paystack refuses a reference it already holds: the first charge may be live, so the outcome is unknown. */
function isDuplicateReference(...parts: (string | undefined)[]): boolean {
  return parts.some((p) => p !== undefined && /duplicate_reference|duplicate transaction reference/i.test(p));
}

/** What Paystack writes in `gateway_response` when a charge fails, mapped to a FailureCode. */
const FAILURES: [RegExp, FailureCode][] = [
  [/insufficient|not enough|low balance/i, 'insufficient_funds'],
  [/cancel|declin|reject|denied|refused/i, 'rejected_by_user'],
  [/timeout|timed out|expired|no response/i, 'timeout'],
  [/limit|exceed/i, 'limit_exceeded'],
  [/invalid|not registered|unknown subscriber|not found/i, 'invalid_account'],
  [/unavailable|try again later|service down/i, 'operator_unavailable'],
];

export function failureCode(gatewayResponse: string | undefined): FailureCode {
  if (!gatewayResponse) return 'operator_error';
  return FAILURES.find(([re]) => re.test(gatewayResponse))?.[1] ?? 'operator_error';
}

interface PsTransaction {
  id?: number | string;
  reference?: string;
  status?: string;
  amount?: number;
  currency?: string;
  gateway_response?: string;
}

interface PsEnvelope<T> {
  status?: boolean;
  message?: string;
  data?: T | null;
}

/** The route of the registry that carries `operator` in `country`, or an error that lists what exists. */
export function paystackRoute(operator: Operator, country: string): ConnectorRoute & { country: string; currency: Currency } {
  const routes = connectorManifest('paystack')?.routes ?? [];
  const route = routes.find((r) => r.country === country.toUpperCase() && r.operators.includes(operator));
  if (!route?.country || !route.currency) {
    const known = routes.map((r) => `${r.country}: ${r.operators.join(', ')}`).join('; ');
    throw new Error(`Paystack does not carry ${operator} in ${country} in Passerelle's registry (${known})`);
  }
  return route as ConnectorRoute & { country: string; currency: Currency };
}

export class PaystackConnector implements Connector {
  readonly operator: Operator;
  readonly name: string;
  readonly livemode: boolean;
  readonly currencies: readonly Currency[];
  readonly supportsPayouts = false;
  // No `idempotentInitiate`: Paystack refuses a reused reference (duplicate_reference), but that does
  // not mean the first charge failed. The engine never retries a failed initiation; lost answers go to
  // findByRequestId, which looks the existing transaction up.
  private readonly provider: string;
  private readonly country: string;
  private readonly baseUrl: string;
  private readonly http: typeof fetch;

  constructor(private readonly config: PaystackConfig) {
    const route = paystackRoute(config.operator, config.country);
    const provider = PROVIDER[route.country]?.[config.operator];
    if (!provider) throw new Error(`Paystack: no mobile money provider slug for ${config.operator} in ${route.country}`);
    this.operator = config.operator;
    this.provider = provider;
    this.country = route.country;
    this.currencies = [route.currency];
    this.livemode = !config.secretKey.startsWith('sk_test_');
    this.name = `${config.operator} via Paystack (${route.country})`;
    this.baseUrl = (config.baseUrl ?? 'https://api.paystack.co').replace(/\/$/, '');
    this.http = config.fetch ?? fetch;
  }

  async initiate(request: ConnectorRequest): Promise<ConnectorResult> {
    if (request.kind !== 'payment') throw new ConnectorError(`Paystack connector: ${request.kind} is not supported yet`, false);
    const res = await send(this.http, `${this.baseUrl}/charge`, {
      method: 'POST',
      headers: { ...this.headers(), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: this.config.customerEmail,
        // Paystack takes the minor unit (pesewas, cents): request.amount is already that.
        amount: request.amount,
        currency: request.currency,
        reference: paystackReference(request.id),
        mobile_money: { phone: paystackPhone(request.phone, this.country), provider: this.provider },
        ...(request.reference ? { metadata: { reference: request.reference } } : {}),
      }),
    });
    if (!res.ok) {
      // Paystack documents this refusal as a 400 on /transaction/initialize; the charge path may answer it the same way.
      const text = await res.clone().text();
      if (isDuplicateReference(text)) throw this.duplicate(text);
      throw await unexpected('Paystack', res, 'charge', { movesMoney: true });
    }
    const body = (await res.json()) as PsEnvelope<PsTransaction> & { code?: string };
    if (!body.status) {
      if (isDuplicateReference(body.code, body.message)) throw this.duplicate(body.message ?? '');
      throw new ConnectorError(`Paystack charge refused: ${body.message ?? 'no message'}`, false);
    }
    const operatorReference = body.data?.id != null ? String(body.data.id) : request.id;
    if (body.data?.status === 'failed') return this.failed(operatorReference, body.data);
    // `pending`, `send_otp`, `pay_offline`...: the customer still has to confirm on the phone.
    return { operatorReference, status: 'pending' };
  }

  async getStatus(request: ConnectorRequest, operatorReference: string): Promise<ConnectorResult> {
    return (await this.lookup(request)) ?? { operatorReference, status: 'pending' };
  }

  async findByRequestId(request: ConnectorRequest): Promise<ConnectorResult | null> {
    return this.lookup(request);
  }

  /** Looks the transaction up by our reference. `null` when Paystack has none yet. */
  private async lookup(request: ConnectorRequest): Promise<ConnectorResult | null> {
    const reference = paystackReference(request.id);
    const res = await send(this.http, `${this.baseUrl}/transaction/verify/${encodeURIComponent(reference)}`, {
      method: 'GET',
      headers: this.headers(),
    });
    if (res.status === 404) return null;
    if (res.status === 400) {
      const text = await res.text();
      if (/not found|no transaction/i.test(text)) return null;
      throw new ConnectorError(`Paystack status failed with HTTP 400 ${text.slice(0, 200)}`, false);
    }
    if (!res.ok) throw await unexpected('Paystack', res, 'status');
    const body = (await res.json()) as PsEnvelope<PsTransaction>;
    const tx = body.data;
    if (!tx) return null;
    const operatorReference = tx.id != null ? String(tx.id) : request.id;
    switch (tx.status) {
      case 'success':
        return this.checkAmount(request, operatorReference, tx);
      case 'failed':
      case 'reversed':
        return this.failed(operatorReference, tx);
      default:
        // `pending`, `abandoned`, `ongoing`, `queued`, or anything new: never guess a failure (ADR 0014).
        return { operatorReference, status: 'pending' };
    }
  }

  /**
   * Check the currency and the amount before reporting success: a mismatch is not a payment. Both amounts
   * are minor units; a higher amount still succeeds, a lower or missing one does not.
   */
  private checkAmount(request: ConnectorRequest, operatorReference: string, tx: PsTransaction): ConnectorResult {
    if (tx.currency !== request.currency || typeof tx.amount !== 'number' || tx.amount < request.amount) {
      const paid = typeof tx.amount === 'number' ? `${toMajorString(tx.amount, tx.currency ?? request.currency)} ${tx.currency ?? 'no currency'}` : 'no amount';
      return {
        operatorReference,
        status: 'failed',
        failureCode: 'operator_error',
        failureMessage: `Paystack reports ${paid}, expected ${toMajorString(request.amount, request.currency)} ${request.currency}`,
      };
    }
    return { operatorReference, status: 'succeeded' };
  }

  /** Not a failure: the charge may exist under our reference, so the engine looks it up (maybeReceived). */
  private duplicate(detail: string): ConnectorError {
    return new ConnectorError(`Paystack refused a reused reference (duplicate_reference): ${detail.slice(0, 200)}`, false, undefined, true);
  }

  private failed(operatorReference: string, tx: PsTransaction): ConnectorResult {
    return {
      operatorReference,
      status: 'failed',
      failureCode: failureCode(tx.gateway_response),
      failureMessage: tx.gateway_response ?? 'Payment failed',
    };
  }

  private headers() {
    return { Authorization: `Bearer ${this.config.secretKey}` };
  }
}

/**
 * One connector per operator, sharing one Paystack account. Without `operators`, every operator the
 * registry lists for the country.
 */
export function paystackConnectors(config: Omit<PaystackConfig, 'operator'> & { operators?: readonly Operator[] }): PaystackConnector[] {
  const { operators, ...shared } = config;
  const country = shared.country.toUpperCase();
  const list =
    operators ?? (connectorManifest('paystack')?.routes ?? []).filter((r) => r.country === country).flatMap((r) => r.operators);
  if (!list.length) throw new Error(`Paystack: no operator for ${country} in Passerelle's registry`);
  return list.map((operator) => new PaystackConnector({ ...shared, operator }));
}
