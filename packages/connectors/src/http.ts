import { ConnectorError } from '@nativia/passerelle-core';

/** fetch with a timeout; network failures become retryable ConnectorErrors. */
export async function send(http: typeof fetch, url: string, init: RequestInit, timeoutMs = 20_000): Promise<Response> {
  try {
    return await http(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    throw new ConnectorError(`network error: ${err instanceof Error ? err.message : err}`, true, err);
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
