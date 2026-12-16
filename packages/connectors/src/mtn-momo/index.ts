import { createHash } from 'node:crypto';
import type { Connector, ConnectorRequest, ConnectorResult } from '@nativia/passerelle-core';
import { ConnectorError, toMajorString } from '@nativia/passerelle-core';
import type { Currency, FailureCode } from '@nativia/passerelle-core';
import { send } from '../http.js';

/**
 * MTN MoMo Collection API (requesttopay). Status: experimental.
 * Get free sandbox credentials at https://momodeveloper.mtn.com (see docs/connectors/mtn-momo.md).
 */
export interface MtnMomoConfig {
  /** Collection product subscription key (Ocp-Apim-Subscription-Key). */
  subscriptionKey: string;
  apiUser: string;
  apiKey: string;
  /** `sandbox` for tests, or the country value MTN gives you, e.g. `mtncameroon`. */
  targetEnvironment: string;
  /** Default: sandbox URL when targetEnvironment is `sandbox`, else the production proxy. */
  baseUrl?: string;
  /** Accepted currencies. The sandbox only accepts EUR. Default: XAF, or EUR in sandbox. */
  currencies?: Currency[];
  fetch?: typeof fetch;
}

const SANDBOX_URL = 'https://sandbox.momodeveloper.mtn.com';
const PRODUCTION_URL = 'https://proxy.momoapi.mtn.com';

const REASONS: Record<string, FailureCode> = {
  NOT_ENOUGH_FUNDS: 'insufficient_funds',
  APPROVAL_REJECTED: 'rejected_by_user',
  PAYER_NOT_FOUND: 'invalid_account',
  PAYEE_NOT_FOUND: 'invalid_account',
  NOT_ALLOWED: 'invalid_account',
  PAYER_LIMIT_REACHED: 'limit_exceeded',
  PAYEE_NOT_ALLOWED_TO_RECEIVE: 'limit_exceeded',
  EXPIRED: 'timeout',
  SERVICE_UNAVAILABLE: 'operator_unavailable',
  COULD_NOT_PERFORM_TRANSACTION: 'operator_error',
  INTERNAL_PROCESSING_ERROR: 'operator_error',
};

export class MtnMomoConnector implements Connector {
  readonly operator = 'mtn_momo' as const;
  readonly livemode: boolean;
  readonly name: string;
  readonly currencies: readonly Currency[];
  readonly supportsPayouts = false; // Disbursement API: on the roadmap
  /** X-Reference-Id is derived from our id: MTN refuses a second request with the same one. */
  readonly idempotentInitiate = true;
  private readonly baseUrl: string;
  private readonly http: typeof fetch;
  private token: { value: string; expiresAt: number } | null = null;

  constructor(private readonly config: MtnMomoConfig) {
    const sandbox = config.targetEnvironment === 'sandbox';
    this.livemode = !sandbox;
    this.name = sandbox ? 'MTN MoMo (sandbox)' : `MTN MoMo (${config.targetEnvironment})`;
    this.baseUrl = (config.baseUrl ?? (sandbox ? SANDBOX_URL : PRODUCTION_URL)).replace(/\/$/, '');
    this.currencies = config.currencies ?? (sandbox ? ['EUR'] : ['XAF']);
    this.http = config.fetch ?? fetch;
  }

  async initiate(request: ConnectorRequest): Promise<ConnectorResult> {
    // Deterministic reference: a retried request cannot create a second debit.
    const referenceId = uuidFrom(request.id);
    const res = await this.call('POST', '/collection/v1_0/requesttopay', {
      headers: { 'X-Reference-Id': referenceId },
      body: {
        amount: toMajorString(request.amount, request.currency),
        currency: request.currency,
        externalId: request.id,
        payer: { partyIdType: 'MSISDN', partyId: request.phone.replace(/^\+/, '') },
        payerMessage: messageFrom(request.description),
        payeeNote: request.id,
      },
    });
    if (res.status === 202 || res.status === 409) return { operatorReference: referenceId, status: 'pending' };
    throw await this.unexpected(res);
  }

  async getStatus(_request: ConnectorRequest, operatorReference: string): Promise<ConnectorResult> {
    const res = await this.call('GET', `/collection/v1_0/requesttopay/${operatorReference}`);
    if (res.status !== 200) throw await this.unexpected(res);
    return this.parseStatus(res, operatorReference);
  }

  private async parseStatus(res: Response, operatorReference: string): Promise<ConnectorResult> {
    const body = (await res.json()) as { status?: string; reason?: string | { code?: string; message?: string } };
    const status = (body.status ?? '').toUpperCase();
    if (status === 'SUCCESSFUL') return { operatorReference, status: 'succeeded' };
    // PENDING, CREATED, ONGOING, or anything new: never guess a failure (ADR 0014).
    if (!['FAILED', 'REJECTED', 'TIMEOUT', 'EXPIRED'].includes(status)) return { operatorReference, status: 'pending' };
    const reason = typeof body.reason === 'string' ? body.reason : body.reason?.code ?? '';
    const message = typeof body.reason === 'object' ? body.reason?.message : undefined;
    if (status === 'TIMEOUT' || status === 'EXPIRED' || reason === 'EXPIRED')
      return { operatorReference, status: 'expired', failureCode: 'timeout', failureMessage: message ?? reason };
    if (status === 'REJECTED') return { operatorReference, status: 'failed', failureCode: 'rejected_by_user', failureMessage: message ?? reason };
    return {
      operatorReference,
      status: 'failed',
      failureCode: REASONS[reason] ?? 'operator_error',
      failureMessage: message ?? (reason || `MTN status ${status}`),
    };
  }

  /** MTN knows the transaction by the reference we derived from our id, so a lost answer can be checked. */
  async findByRequestId(request: ConnectorRequest): Promise<ConnectorResult | null> {
    const referenceId = uuidFrom(request.id);
    const res = await this.call('GET', `/collection/v1_0/requesttopay/${referenceId}`);
    if (res.status === 404) return null;
    if (res.status !== 200) throw await this.unexpected(res);
    return this.parseStatus(res, referenceId);
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now() + 30_000) return this.token.value;
    const basic = Buffer.from(`${this.config.apiUser}:${this.config.apiKey}`).toString('base64');
    const res = await this.send(`${this.baseUrl}/collection/token/`, {
      method: 'POST',
      headers: { Authorization: `Basic ${basic}`, 'Ocp-Apim-Subscription-Key': this.config.subscriptionKey },
    });
    if (res.status !== 200) throw await this.unexpected(res, 'token');
    const body = (await res.json()) as { access_token: string; expires_in: number };
    this.token = { value: body.access_token, expiresAt: Date.now() + body.expires_in * 1000 };
    return this.token.value;
  }

  private async call(method: string, path: string, opts: { headers?: Record<string, string>; body?: unknown } = {}) {
    const token = await this.accessToken();
    return this.send(`${this.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Target-Environment': this.config.targetEnvironment,
        'Ocp-Apim-Subscription-Key': this.config.subscriptionKey,
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
        ...opts.headers,
      },
      ...(opts.body ? { body: JSON.stringify(opts.body) } : {}),
    });
  }

  private send(url: string, init: RequestInit): Promise<Response> {
    return send(this.http, url, init);
  }

  private async unexpected(res: Response, step = 'request'): Promise<ConnectorError> {
    const text = await res.text().catch(() => '');
    const retryable = res.status >= 500 || res.status === 429;
    return new ConnectorError(`MTN ${step} failed with HTTP ${res.status} ${text.slice(0, 200)}`.trim(), retryable);
  }
}

/**
 * The text the customer sees. MTN refuses the whole request when it holds anything but letters,
 * digits and / + , . : = @ _ - (seen in the sandbox): an apostrophe must not block a payment.
 */
function messageFrom(description: string | null | undefined): string {
  const text = (description ?? '').normalize('NFC').slice(0, 160);
  return text.replace(/[^\p{L}\p{Nd}/+,.:=@_-]+/gu, ' ').trim() || 'Payment';
}

/** Formats the first 128 bits of sha256(input) as a version 4 UUID, as MTN requires. */
export function uuidFrom(input: string): string {
  const h = createHash('sha256').update(input).digest();
  h[6] = (h[6]! & 0x0f) | 0x40;
  h[8] = (h[8]! & 0x3f) | 0x80;
  const hex = h.subarray(0, 16).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
