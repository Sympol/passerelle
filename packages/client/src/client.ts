import { ApiError, NetworkError } from './errors.js';
import type { ErrorType } from './models.generated.js';
import { Operations, type RequestOptions } from './operations.generated.js';

export interface PasserelleOptions {
  /** In milliseconds. A payment waits for the operator's answer, which can take a while. Default 30 000 */
  timeout?: number;
  /** Sends the requests in place of the global `fetch`, e.g. in your tests */
  fetch?: typeof fetch;
}

/**
 * Calls a Passerelle server with its secret key. For your backend only, never in an app or a page.
 *
 * Every call throws `ApiError` when Passerelle refuses it, and `NetworkError` when it does not answer.
 */
export class Passerelle extends Operations {
  readonly #url: string;
  readonly #apiKey: string;
  readonly #options: PasserelleOptions;

  /**
   * @param url Your Passerelle server, e.g. https://pay.myshop.cm
   * @param apiKey Its secret key
   */
  constructor(url: string, apiKey: string, options: PasserelleOptions = {}) {
    super();
    this.#url = new URL(url).href.replace(/\/+$/, '');
    // Checked here because `fetch` would quote the key in its error.
    if (!apiKey || !/^[\x21-\x7e]+$/.test(apiKey)) throw new TypeError('The API key is empty, or has a space, an accent or a line break');
    this.#apiKey = apiKey;
    this.#options = options;
  }

  protected async request<T>(method: string, path: string, { query = {}, body, idempotencyKey }: RequestOptions = {}): Promise<T> {
    const url = new URL(this.#url + path);
    for (const [name, value] of Object.entries(query)) if (value !== undefined) url.searchParams.set(name, String(value));
    const headers: Record<string, string> = { accept: 'application/json', authorization: `Bearer ${this.#apiKey}` };
    if (idempotencyKey !== undefined) {
      // Not a string, e.g. the `null` of an empty column: every order would share the key "null", and the first payment.
      if (typeof idempotencyKey !== 'string' || !/^[\x20-\x7e]{1,255}$/.test(idempotencyKey)) throw new TypeError('An idempotency key is a text of 1 to 255 characters, without accents or line breaks');
      headers['idempotency-key'] = idempotencyKey;
    }
    if (body) headers['content-type'] = 'application/json';

    let status: number;
    let text: string;
    try {
      const response = await (this.#options.fetch ?? fetch)(url, {
        method,
        headers,
        body: body && JSON.stringify(body),
        // A redirect would send the secret key to another address, and turn a POST into a GET.
        redirect: 'manual',
        // Next.js may keep the answer of a GET and show an old status. Spread: Node's own types do not know this option.
        ...{ cache: 'no-store' },
        signal: AbortSignal.timeout(this.#options.timeout ?? 30_000),
      });
      status = response.status;
      text = await response.text();
    } catch (cause) {
      // Next.js stops a page it must render on each visit with an error of its own, marked with a digest.
      if (cause instanceof Error && 'digest' in cause) throw cause;
      const { message, cause: reason } = cause as Error;
      throw new NetworkError(`${method} ${url}: ${(reason as Error | undefined)?.message || message}`, { cause, idempotencyKey });
    }

    const answer = parseObject(text);
    if (status >= 200 && status < 300 && answer) return answer as T;
    const refusal = (answer?.error ?? {}) as { type?: ErrorType; message?: string; param?: string };
    throw new ApiError(refusal.message ?? `${method} ${url}: HTTP ${status}, not an answer from Passerelle`, { ...refusal, status, idempotencyKey });
  }
}

function parseObject(text: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}
