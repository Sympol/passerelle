import { createHash, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { Engine } from '../core/engine.js';
import { ApiError } from '../core/errors.js';
import type { CreateTransactionInput, TransactionKind } from '../core/types.js';
import type { WebhookDispatcher } from '../core/webhooks.js';
import { SCENARIOS } from '../simulator/scenarios.js';
import type { SimulatedNetwork } from '../simulator/simulator.js';
import { checkoutHtml, dashboardHtml } from './dashboard.js';

export interface ServerOptions {
  engine: Engine;
  /** Secret API key expected in `Authorization: Bearer <key>`. */
  apiKey: string;
  webhooks?: WebhookDispatcher;
  /** When set, exposes the simulator controls and the local dashboard. Never enable in production. */
  simulator?: SimulatedNetwork;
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

  if (o.simulator && method === 'GET' && path === '/') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(dashboardHtml(o.apiKey));
  }

  if (o.simulator && method === 'GET' && path.startsWith('/checkout/')) {
    const tx = await o.engine.get(decodeURIComponent(path.slice('/checkout/'.length)));
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(checkoutHtml(o.apiKey, tx));
  }

  if (!path.startsWith('/v1/')) throw new ApiError(404, 'not_found', `No route for ${method} ${path}`);
  authenticate(req, o.apiKey);

  const seg = path.split('/').slice(2); // after "/v1"
  const [resource, id, action] = seg;

  if (resource === 'operators' && method === 'GET' && !id) {
    return send(res, 200, {
      object: 'list',
      data: o.engine.listConnectors().map((c) => ({
        operator: c.operator,
        name: c.name,
        livemode: c.livemode,
        currencies: c.currencies,
        payouts: c.supportsPayouts,
      })),
    });
  }

  if (resource === 'payments' || resource === 'payouts') {
    const kind: TransactionKind = resource === 'payments' ? 'payment' : 'payout';
    if (method === 'POST' && !id) {
      const raw = await readBody(req);
      return idempotent(o, req, res, `${kind}:${raw}`, async () => {
        const input = parseJson(raw) as CreateTransactionInput;
        return { status: 201, body: await o.engine.create(kind, input) };
      });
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

  if (resource === 'simulator' && o.simulator) {
    if (method === 'GET' && id === 'scenarios') return send(res, 200, { object: 'list', data: SCENARIOS });
    if (method === 'GET' && id === 'webhooks')
      return send(res, 200, { object: 'list', data: o.webhooks?.deliveries ?? [], endpoints: o.webhooks?.endpoints.map((e) => e.url) ?? [] });
    // POST /v1/simulator/transactions/:id/approve|decline
    const txId = action;
    const verb = seg[3];
    if (method === 'POST' && id === 'transactions' && txId && (verb === 'approve' || verb === 'decline')) {
      const tx = await o.engine.get(txId);
      if (!tx.operator_reference || !o.simulator.resolve(tx.operator_reference, verb === 'approve' ? 'succeeded' : 'failed'))
        throw new ApiError(400, 'invalid_request', 'This transaction is not pending in the simulator, or was already resolved');
      return send(res, 200, await o.engine.refresh(txId));
    }
  }

  throw new ApiError(404, 'not_found', `No route for ${method} ${path}`);
}

async function expectKind(o: ServerOptions, id: string, kind: TransactionKind) {
  const tx = await o.engine.get(id);
  if (tx.object !== kind) throw new ApiError(404, 'not_found', `No ${kind} with id ${id}`);
  return tx;
}

async function idempotent(
  o: ServerOptions,
  req: IncomingMessage,
  res: ServerResponse,
  fingerprintSource: string,
  run: () => Promise<{ status: number; body: unknown }>,
) {
  const key = header(req, 'idempotency-key');
  if (!key) {
    const r = await run();
    return send(res, r.status, r.body);
  }
  if (key.length > 255) throw new ApiError(400, 'invalid_request', 'Idempotency-Key is too long (255 max)');
  const fingerprint = createHash('sha256').update(fingerprintSource).digest('hex');
  const existing = await o.engine.store.getIdempotency(key);
  if (existing) {
    if (existing.fingerprint !== fingerprint)
      throw new ApiError(409, 'idempotency_conflict', 'This Idempotency-Key was already used with a different request');
    res.setHeader('idempotent-replayed', 'true');
    return send(res, existing.status, existing.body);
  }
  const r = await run();
  await o.engine.store.setIdempotency(key, { fingerprint, status: r.status, body: r.body });
  return send(res, r.status, r.body);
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

function send(res: ServerResponse, status: number, body: unknown) {
  if (res.headersSent) return;
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body, null, 2));
}
