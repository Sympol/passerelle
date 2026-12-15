import { timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { Engine, HttpRoute, Transaction } from '@nativia/passerelle-core';
import { ApiError } from '@nativia/passerelle-core';
import type { CreateRefundInput, CreateTransactionInput, TransactionKind } from '@nativia/passerelle-core';

export interface ServerOptions {
  engine: Engine;
  /** Secret API key expected in `Authorization: Bearer <key>`. */
  apiKey: string;
  /** Extra endpoints contributed by other packages, e.g. the simulator controls in dev. */
  routes?: HttpRoute[];
  /**
   * Pages served without authentication. `html` is the developer dashboard on `/`: it may
   * contain `<!--passerelle-config-->`, replaced by the runtime config (dev only).
   * `checkoutHtml` is the customer page on `/checkout/:id`: it never receives any key.
   */
  ui?: { html?: string; checkoutHtml?: string; assets: Record<string, { type: string; body: string | Uint8Array }> };
}

const MAX_BODY = 100 * 1024;

export function createPasserelleServer(options: ServerOptions): Server {
  return createServer((req, res) => {
    handle(options, req, res).catch((err) => {
      const apiErr = err instanceof ApiError ? err : new ApiError(500, 'operator_error', 'Internal error');
      if (!(err instanceof ApiError)) console.error(err);
      send(res, apiErr.status, apiErr.toJSON());
    });
  });
}

async function handle(o: ServerOptions, req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = req.method ?? 'GET';

  if (path === '/health') return send(res, 200, { status: 'ok' });

  if (o.ui && method === 'GET') {
    const asset = o.ui.assets[path];
    if (asset) {
      res.writeHead(200, { 'content-type': asset.type, 'cache-control': 'no-cache' });
      return res.end(asset.body);
    }
    if (path === '/' && o.ui.html) {
      // Development only: the dashboard runs on localhost with the test key.
      const config = JSON.stringify({ apiKey: o.apiKey }).replace(/</g, '\\u003c');
      return sendHtml(res, o.ui.html.replace('<!--passerelle-config-->', `<script>window.__PASSERELLE__=${config}</script>`));
    }
    if (o.ui.checkoutHtml && /^\/checkout\/[\w-]+$/.test(path)) return sendHtml(res, o.ui.checkoutHtml);
  }

  if (!path.startsWith('/v1/')) throw new ApiError(404, 'not_found', `No route for ${method} ${path}`);

  const seg = path.split('/').slice(2); // after "/v1"
  const [resource, id, action] = seg;

  // Customer facing: what a checkout page may show, without the secret key.
  if (resource === 'checkout' && method === 'GET' && id && !action) return send(res, 200, publicView(await o.engine.get(id)));

  for (const route of o.routes ?? []) {
    const params = match(route.path, path);
    if (!params || route.method !== method) continue;
    if (!route.public) authenticate(req, o.apiKey);
    const body = method === 'POST' ? parseJson(await readBody(req)) : undefined;
    const r = await route.handle({ params, query: url.searchParams, body });
    return send(res, r.status, r.body);
  }

  authenticate(req, o.apiKey);

  if (resource === 'operators' && method === 'GET' && !id) {
    return send(res, 200, {
      object: 'list',
      data: o.engine.listConnectors().map((c) => ({
        operator: c.operator,
        name: c.name,
        livemode: c.livemode,
        currencies: c.currencies,
        payouts: c.supportsPayouts,
        refunds: c.supportsRefunds ?? false,
      })),
    });
  }

  if (resource === 'payments' && id && action === 'refunds') {
    if (method === 'POST') {
      const input = parseJson(await readBody(req)) as CreateRefundInput;
      const key = header(req, 'idempotency-key');
      const { transaction, replayed } = await o.engine.refund(id, input ?? {}, key === undefined ? {} : { idempotencyKey: key });
      if (replayed) res.setHeader('idempotent-replayed', 'true');
      return send(res, replayed ? 200 : 201, transaction);
    }
    if (method === 'GET') {
      await expectKind(o, id, 'payment');
      return send(res, 200, { object: 'list', data: await o.engine.listRefunds(id) });
    }
  }

  if (resource === 'payments' || resource === 'payouts' || resource === 'refunds') {
    const kind: TransactionKind = resource === 'payments' ? 'payment' : resource === 'payouts' ? 'payout' : 'refund';
    if (method === 'POST' && !id && kind !== 'refund') {
      const input = parseJson(await readBody(req)) as CreateTransactionInput;
      const key = header(req, 'idempotency-key');
      const { transaction, replayed } = await o.engine.execute(kind, input, key === undefined ? {} : { idempotencyKey: key });
      if (replayed) res.setHeader('idempotent-replayed', 'true');
      return send(res, replayed ? 200 : 201, transaction);
    }
    if (method === 'GET' && !id) {
      const limit = Number(url.searchParams.get('limit') ?? 20);
      return send(res, 200, { object: 'list', data: await o.engine.list(kind, Number.isFinite(limit) ? limit : 20) });
    }
    if (method === 'GET' && id && !action) return send(res, 200, await expectKind(o, id, kind));
    if (method === 'POST' && id && action === 'refresh') {
      await expectKind(o, id, kind);
      return send(res, 200, await o.engine.refresh(id));
    }
  }

  throw new ApiError(404, 'not_found', `No route for ${method} ${path}`);
}

/** The subset of a transaction a customer may see: no metadata, no operator reference, a masked number. */
export function publicView(tx: Transaction) {
  return {
    id: tx.id,
    object: 'checkout',
    amount: tx.amount,
    currency: tx.currency,
    operator: tx.operator,
    phone: maskPhone(tx.phone),
    reference: tx.reference,
    description: tx.description,
    status: tx.status,
    failure_code: tx.failure_code,
    next_action: tx.next_action,
    livemode: tx.livemode,
    expires_at: tx.expires_at,
  };
}

/** "+237670000000" -> "+237 6•• ••• •00". Enough for customers to recognize their number. */
export function maskPhone(phone: string): string {
  const m = /^(\+\d{3})(\d)(\d+)(\d{2})$/.exec(phone);
  return m ? `${m[1]} ${m[2]}${'•'.repeat(m[3]!.length)}${m[4]}` : '•••';
}

function match(pattern: string, path: string): Record<string, string> | null {
  const a = pattern.split('/');
  const b = path.split('/');
  if (a.length !== b.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i]!.startsWith(':')) params[a[i]!.slice(1)] = decodeURIComponent(b[i]!);
    else if (a[i] !== b[i]) return null;
  }
  return params;
}

async function expectKind(o: ServerOptions, id: string, kind: TransactionKind) {
  const tx = await o.engine.get(id);
  if (tx.object !== kind) throw new ApiError(404, 'not_found', `No ${kind} with id ${id}`);
  return tx;
}

function authenticate(req: IncomingMessage, apiKey: string) {
  const auth = header(req, 'authorization') ?? '';
  const given = Buffer.from(auth.replace(/^Bearer\s+/i, ''));
  const expected = Buffer.from(apiKey);
  if (given.length !== expected.length || !timingSafeEqual(given, expected))
    throw new ApiError(401, 'authentication_error', 'Missing or invalid API key. Send "Authorization: Bearer <key>".');
}

function header(req: IncomingMessage, name: string): string | undefined {
  const v = req.headers[name];
  return Array.isArray(v) ? v[0] : v;
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new ApiError(413, 'invalid_request', 'Body too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw || '{}');
  } catch {
    throw new ApiError(400, 'invalid_request', 'Body is not valid JSON');
  }
}

function sendHtml(res: ServerResponse, body: string) {
  res.writeHead(200, {
    'content-type': 'text/html; charset=utf-8',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
  });
  res.end(body);
}

function send(res: ServerResponse, status: number, body: unknown) {
  if (res.headersSent) return;
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body, null, 2));
}
