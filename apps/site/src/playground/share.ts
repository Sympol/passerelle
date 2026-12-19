/**
 * A playground request in the address: `#req=` and the request as base64url JSON, so that a link
 * opens the same request, ready to send. Nothing here touches the page: the playground reads and
 * writes the hash, these functions only turn a request into text and back.
 */

/** What a link keeps: the endpoint tile, the ending, and the request as it stands in the editor. */
export interface SharedRequest {
  /** The endpoint tile (`create`, `get`...). */
  endpoint: string;
  /** The ending, the last 4 digits of the number (`0000`...). */
  scenario: string;
  method: 'GET' | 'POST';
  path: string;
  /** The Idempotency-Key, empty for none. */
  key: string;
  /** The JSON body as typed, empty for none. It may not be valid JSON: it is kept as it is. */
  body: string;
}

/** The version of the format. A link of another version is ignored, never half read. */
const VERSION = 1;
const PREFIX = '#req=';
/** Longer than any request the playground writes, short enough for every browser's address bar. */
const MAX_LENGTH = 8_000;

/** The hash for a request: `#req=` and base64url of its JSON. */
export function toHash(r: SharedRequest): string {
  const json = JSON.stringify({ v: VERSION, e: r.endpoint, s: r.scenario, m: r.method, p: r.path, k: r.key, b: r.body });
  return PREFIX + toBase64Url(json);
}

/**
 * The request in a hash, or null for anything else: no hash, another hash, a broken or old link.
 * `endpoints` and `scenarios` are the names the page knows: a link naming another is not used.
 */
export function fromHash(hash: string, endpoints: readonly string[], scenarios: readonly string[]): SharedRequest | null {
  if (!hash.startsWith(PREFIX) || hash.length > PREFIX.length + MAX_LENGTH) return null;
  let data: unknown;
  try {
    data = JSON.parse(fromBase64Url(hash.slice(PREFIX.length)));
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const { v, e, s, m, p, k, b } = data as Record<string, unknown>;
  if (v !== VERSION) return null;
  if (typeof e !== 'string' || !endpoints.includes(e)) return null;
  if (typeof s !== 'string' || !scenarios.includes(s)) return null;
  if (m !== 'GET' && m !== 'POST') return null;
  if (typeof p !== 'string' || !p.startsWith('/')) return null;
  if (typeof k !== 'string' || typeof b !== 'string') return null;
  return { endpoint: e, scenario: s, method: m, path: p, key: k, body: b };
}

/**
 * The request as a curl command for the local server. Every value goes in single quotes, as one
 * shell word: a link can fill the path, the key and the body, and pasting the command must never
 * run what they hold. A body that is valid JSON is sent compact, any other body as it was typed.
 */
export function toCurl(r: Pick<SharedRequest, 'method' | 'path' | 'key' | 'body'>): string {
  const lines = [`curl -X ${r.method} ${sh(`http://localhost:8787${r.path.trim()}`)}`, `  -H 'Authorization: Bearer sk_test_passerelle'`];
  if (r.key.trim()) lines.push(`  -H ${sh(`Idempotency-Key: ${r.key.trim()}`)}`);
  if (r.method === 'POST' && r.body.trim()) lines.push(`  -d ${sh(compact(r.body))}`);
  return lines.join(' \\\n');
}

/** One shell word: nothing inside single quotes is interpreted, and a ' is closed, escaped and reopened. */
function sh(text: string): string {
  return `'${text.replace(/'/g, `'\\''`)}'`;
}

function compact(body: string): string {
  try {
    return JSON.stringify(JSON.parse(body));
  } catch {
    return body;
  }
}

/** UTF-8 first: a body can hold "é" or "₦", which btoa alone refuses. */
function toBase64Url(text: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Throws on anything that is not base64url of UTF-8 text; fromHash turns that into null. */
function fromBase64Url(text: string): string {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) throw new Error('not base64url');
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}
