import { type Payment, PaymentError, type PaymentRequest, paymentFromJson } from './payment.js';

/**
 * Where the sheet creates payments and reads their status.
 *
 * The app never holds the Passerelle secret key: it asks **your** backend to create the payment,
 * and your backend calls `POST /v1/payments` with the key. Implement this to plug in your own API
 * client, or use {@link httpPaymentBackend}.
 */
export interface PaymentBackend {
  createPayment(request: PaymentRequest): Promise<Payment>;
  getPayment(id: string): Promise<Payment>;
}

export type HttpPaymentBackendOptions = {
  /** Your endpoint. It receives `{"amount", "currency", "phone", "operator", "reference"}`. */
  readonly createUrl: string;
  /** Called before each request, e.g. to add your user's session token. */
  readonly headers?: () => Record<string, string> | Promise<Record<string, string>>;
  readonly timeoutMs?: number;
} & (
  | {
      /** Your Passerelle server: the status is read from `GET /v1/checkout/{id}`, public and without a key. */
      readonly passerelleUrl: string;
    }
  | {
      /** Reads the status from your backend instead. */
      readonly statusUrl: (id: string) => string;
    }
);

/**
 * A ready made {@link PaymentBackend} over HTTP. Your endpoint checks the order, calls Passerelle
 * with its secret key and returns the payment JSON as Passerelle sent it.
 */
export function httpPaymentBackend(options: HttpPaymentBackendOptions): PaymentBackend {
  async function send(method: 'GET' | 'POST', url: string, body?: PaymentRequest): Promise<Payment> {
    const headers = {
      Accept: 'application/json',
      ...(body && { 'Content-Type': 'application/json' }),
      ...(await options.headers?.()),
    };
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), options.timeoutMs ?? 20_000);
    let status: number;
    let text: string;
    try {
      const res = await fetch(url, { method, headers, body: body && JSON.stringify(body), signal: abort.signal });
      status = res.status;
      text = await res.text();
    } catch (e) {
      throw new PaymentError(abort.signal.aborted ? 'Network timeout' : `Network error: ${e instanceof Error ? e.message : e}`);
    } finally {
      clearTimeout(timer);
    }
    if (status < 200 || status > 299) {
      let message: unknown;
      try {
        message = JSON.parse(text)?.error?.message;
      } catch {}
      throw new PaymentError(`HTTP ${status}: ${typeof message === 'string' ? message : text.slice(0, 200)}`, {
        retryable: status >= 500 || status === 429,
      });
    }
    try {
      return paymentFromJson(JSON.parse(text));
    } catch (e) {
      throw new PaymentError(`Unexpected response: ${e instanceof Error ? e.message : e}`, { retryable: false });
    }
  }

  return {
    createPayment: (request) => send('POST', options.createUrl, request),
    getPayment: (id) =>
      send(
        'GET',
        'statusUrl' in options
          ? options.statusUrl(id)
          : `${options.passerelleUrl.replace(/\/+$/, '')}/v1/checkout/${encodeURIComponent(id)}`,
      ),
  };
}
