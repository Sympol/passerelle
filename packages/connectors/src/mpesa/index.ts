import type { Connector, ConnectorRequest, ConnectorResult } from '@nativia/passerelle-core';
import { ConnectorError, toWholeMajor } from '@nativia/passerelle-core';
import type { Currency, FailureCode } from '@nativia/passerelle-core';
import { send, TokenCache, unexpected } from '../http.js';

/**
 * Safaricom M-Pesa Daraja, M-Pesa Express (STK push). Status: experimental.
 * Free sandbox credentials at https://developer.safaricom.co.ke (see docs/connectors/mpesa.md).
 */
export interface MpesaConfig {
  consumerKey: string;
  consumerSecret: string;
  /** Paybill or till (head office) short code. Sandbox: 174379. */
  shortCode: string;
  /** Lipa Na M-Pesa Online passkey. */
  passkey: string;
  /** Daraja requires a public HTTPS callback URL. Passerelle polls the status, so any valid URL works. */
  callbackUrl: string;
  /** `CustomerPayBillOnline` (default) or `CustomerBuyGoodsOnline`. */
  transactionType?: 'CustomerPayBillOnline' | 'CustomerBuyGoodsOnline';
  /** Receiving party when it differs from shortCode (till number for Buy Goods). */
  partyB?: string;
  environment?: 'sandbox' | 'production';
  baseUrl?: string;
  fetch?: typeof fetch;
}

/** The results that mean no money moved. Any other code is unknown, not failed (ADR 0014). */
const RESULT_CODES: Record<string, { status: 'failed' | 'expired'; code: FailureCode }> = {
  '1': { status: 'failed', code: 'insufficient_funds' },
  '2': { status: 'failed', code: 'limit_exceeded' },
  '3': { status: 'failed', code: 'limit_exceeded' },
  '4': { status: 'failed', code: 'limit_exceeded' },
  '8': { status: 'failed', code: 'limit_exceeded' },
  '17': { status: 'failed', code: 'limit_exceeded' },
  '1032': { status: 'failed', code: 'rejected_by_user' },
  '2001': { status: 'failed', code: 'rejected_by_user' },
  '1037': { status: 'expired', code: 'timeout' },
  '1019': { status: 'expired', code: 'timeout' },
  '1001': { status: 'failed', code: 'operator_unavailable' },
  '1025': { status: 'failed', code: 'operator_error' },
  '2028': { status: 'failed', code: 'operator_error' },
  '8006': { status: 'failed', code: 'invalid_account' },
  '9999': { status: 'failed', code: 'operator_error' },
};

export class MpesaConnector implements Connector {
  readonly operator = 'mpesa' as const;
  readonly livemode: boolean;
  readonly name: string;
  readonly currencies: readonly Currency[] = ['KES'];
  readonly supportsPayouts = false; // B2C: on the roadmap
  private readonly baseUrl: string;
  private readonly http: typeof fetch;
  private readonly tokens = new TokenCache();

  constructor(private readonly config: MpesaConfig) {
    const sandbox = (config.environment ?? 'sandbox') === 'sandbox';
    this.livemode = !sandbox;
    this.name = sandbox ? 'M-Pesa (Daraja sandbox)' : 'M-Pesa (Kenya)';
    this.baseUrl = (config.baseUrl ?? (sandbox ? 'https://sandbox.safaricom.co.ke' : 'https://api.safaricom.co.ke')).replace(/\/$/, '');
    this.http = config.fetch ?? fetch;
  }

  async initiate(request: ConnectorRequest): Promise<ConnectorResult> {
    // Daraja takes whole shillings; Passerelle amounts are in cents (KES has 2 decimals in ISO 4217).
    const amount = toWholeMajor(request.amount, request.currency);
    if (amount === null) throw new ConnectorError('M-Pesa accepts whole shillings only: amount must be a multiple of 100', false);
    const { password, timestamp } = this.password();
    const phone = request.phone.replace(/^\+/, '');
    const res = await this.call('/mpesa/stkpush/v1/processrequest', {
      BusinessShortCode: this.config.shortCode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: this.config.transactionType ?? 'CustomerPayBillOnline',
      Amount: amount,
      PartyA: phone,
      PartyB: this.config.partyB ?? this.config.shortCode,
      PhoneNumber: phone,
      CallBackURL: this.config.callbackUrl,
      AccountReference: (request.reference ?? request.id).slice(0, 12),
      TransactionDesc: (request.description ?? 'Payment').slice(0, 13),
    });
    const body = (await res.json().catch(() => ({}))) as { CheckoutRequestID?: string; ResponseCode?: string; errorMessage?: string };
    if (res.ok && body.ResponseCode === '0' && body.CheckoutRequestID)
      return { operatorReference: body.CheckoutRequestID, status: 'pending' };
    // Accepted, but the answer was cut or is not Daraja's: the prompt may be on the customer's phone.
    if (res.ok && body.ResponseCode === undefined)
      throw new ConnectorError(`M-Pesa STK push: unreadable answer (HTTP ${res.status})`, false, undefined, true);
    throw new ConnectorError(`M-Pesa STK push refused: ${body.errorMessage ?? res.status}`, res.status >= 500 || res.status === 429);
  }

  async getStatus(_request: ConnectorRequest, operatorReference: string): Promise<ConnectorResult> {
    const { password, timestamp } = this.password();
    const res = await this.call('/mpesa/stkpushquery/v1/query', {
      BusinessShortCode: this.config.shortCode,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: operatorReference,
    });
    const body = (await res.json().catch(() => ({}))) as {
      ResultCode?: string | number;
      ResultDesc?: string;
      errorCode?: string;
      errorMessage?: string;
    };
    // While the customer has not answered, Daraja replies with "The transaction is being processed".
    if (body.errorCode === '500.001.1001') return { operatorReference, status: 'pending' };
    if (body.ResultCode === undefined) throw new ConnectorError(`M-Pesa query failed: ${body.errorMessage ?? res.status}`, true);
    const code = String(body.ResultCode);
    if (code === '0') return { operatorReference, status: 'succeeded' };
    const description = body.ResultDesc ?? 'no description';
    const mapped = RESULT_CODES[code];
    if (mapped) return { operatorReference, status: mapped.status, failureCode: mapped.code, failureMessage: description };
    // The sandbox also says "still under processing" with a ResultCode, while the prompt is open (issue #6).
    if (/under processing/i.test(description)) return { operatorReference, status: 'pending' };
    // The customer may still pay. The engine logs this and asks again.
    throw new ConnectorError(`M-Pesa answered with an unknown ResultCode ${code}: ${description}`, true);
  }

  /** Password = base64(shortCode + passkey + timestamp), timestamp in Kenyan time (UTC+3). */
  password(now = new Date()) {
    const eat = new Date(now.getTime() + 3 * 3600_000).toISOString();
    const timestamp = eat.slice(0, 19).replace(/[-T:]/g, '');
    const password = Buffer.from(`${this.config.shortCode}${this.config.passkey}${timestamp}`).toString('base64');
    return { password, timestamp };
  }

  private async call(path: string, body: unknown) {
    const token = await this.tokens.get(async () => {
      const basic = Buffer.from(`${this.config.consumerKey}:${this.config.consumerSecret}`).toString('base64');
      const res = await send(this.http, `${this.baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
        method: 'GET',
        headers: { Authorization: `Basic ${basic}` },
      });
      if (res.status !== 200) throw await unexpected('M-Pesa', res, 'token');
      const t = (await res.json()) as { access_token: string; expires_in: string | number };
      return { value: t.access_token, expiresInSeconds: Number(t.expires_in) || 3599 };
    });
    return send(this.http, `${this.baseUrl}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }
}
