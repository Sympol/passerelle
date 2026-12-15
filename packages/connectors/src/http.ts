import { ConnectorError } from '@nativia/passerelle-core';

/** Errors raised before any byte left: the operator cannot have received the request. */
const NOT_SENT = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT']);

/**
 * fetch with a timeout; network failures become retryable ConnectorErrors. A timeout or a
 * connection cut after sending is marked `maybeReceived`: the operator may have the request.
 */
export async function send(http: typeof fetch, url: string, init: RequestInit, timeoutMs = 20_000): Promise<Response> {
  try {
    return await http(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    const code = (err as { cause?: { code?: string } })?.cause?.code;
    const maybeReceived = !(code && NOT_SENT.has(code));
    throw new ConnectorError(`network error: ${err instanceof Error ? err.message : err}`, true, err, maybeReceived);
  }
}

/** Turns an unexpected HTTP answer into a ConnectorError. 5xx and 429 are retryable. */
export async function unexpected(operator: string, res: Response, step = 'request'): Promise<ConnectorError> {
  const text = await res.text().catch(() => '');
  const retryable = res.status >= 500 || res.status === 429;
  return new ConnectorError(`${operator} ${step} failed with HTTP ${res.status} ${text.slice(0, 200)}`.trim(), retryable);
}

/** Caches an OAuth access token until 30 seconds before it expires. */
export class TokenCache {
  private token: { value: string; expiresAt: number } | null = null;

  async get(fetchToken: () => Promise<{ value: string; expiresInSeconds: number }>): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now() + 30_000) return this.token.value;
    const t = await fetchToken();
    this.token = { value: t.value, expiresAt: Date.now() + t.expiresInSeconds * 1000 };
    return t.value;
  }
}
