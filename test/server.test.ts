import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import type { Engine } from '../src/core/engine.js';
import { verifySignature } from '../src/core/webhook-signature.js';
import { WebhookDispatcher } from '../src/core/webhooks.js';
import { createPasserelleServer } from '../src/server/server.js';
import { fastEngine, listen } from './helpers.js';

const KEY = 'sk_test_0123456789abcdef';
let base: string;
let server: Server;
let receiver: Server;
let engine: Engine;
const received: { body: string; signature: string }[] = [];
let failFirst = true;

before(async () => {
  receiver = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      if (failFirst) {
        failFirst = false;
        res.writeHead(500).end();
        return;
      }
      received.push({ body, signature: String(req.headers['passerelle-signature']) });
      res.writeHead(200).end();
    });
  });
  const hookUrl = await listen(receiver);
  const webhooks = new WebhookDispatcher({ endpoints: [{ url: `${hookUrl}/hooks`, secret: 'whsec_x' }], retryDelaysMs: [20, 20] });
  const fe = fastEngine({ webhooks });
  engine = fe.engine;
  server = createPasserelleServer({ engine, apiKey: KEY, webhooks, simulator: fe.network });
  base = await listen(server);
});

after(() => {
  engine.close();
  server.close();
  receiver.close();
});

const call = (path: string, init: RequestInit & { key?: string | null } = {}) =>
  fetch(base + path, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(init.key === null ? {} : { authorization: `Bearer ${init.key ?? KEY}` }),
      ...(init.headers as Record<string, string>),
    },
  });

describe('HTTP API', () => {
  it('answers /health without auth', async () => {
    assert.equal((await call('/health', { key: null })).status, 200);
  });

  it('requires the API key', async () => {
    assert.equal((await call('/v1/payments', { key: null })).status, 401);
    const res = await call('/v1/payments', { key: 'nope' });
    assert.equal(res.status, 401);
    assert.equal(((await res.json()) as { error: { type: string } }).error.type, 'authentication_error');
  });

  it('creates, reads and lists a payment, then delivers a signed webhook after a retry', async () => {
    const res = await call('/v1/payments', { method: 'POST', body: JSON.stringify({ amount: 1500, currency: 'XAF', phone: '+237690000000', reference: 'order-42' }) });
    assert.equal(res.status, 201);
    const tx = (await res.json()) as { id: string; operator: string; reference: string };
    assert.equal(tx.operator, 'orange_money');
    assert.equal(tx.reference, 'order-42');
    assert.equal((await call(`/v1/payments/${tx.id}`)).status, 200);
    assert.equal((await call(`/v1/payouts/${tx.id}`)).status, 404);
    const list = (await (await call('/v1/payments')).json()) as { data: { id: string }[] };
    assert.ok(list.data.some((t) => t.id === tx.id));

    for (let i = 0; i < 100 && !received.length; i++) await new Promise((r) => setTimeout(r, 20));
    assert.equal(received.length, 1, 'delivered once after the first 500');
    const { body, signature } = received[0]!;
    assert.ok(verifySignature(body, signature, 'whsec_x'));
    const event = JSON.parse(body);
    assert.equal(event.type, 'payment.succeeded');
    assert.equal(event.data.id, tx.id);
  });

  it('replays idempotent requests and rejects conflicting ones', async () => {
    const body = JSON.stringify({ amount: 700, currency: 'XAF', phone: '+237670000000' });
    const headers = { 'idempotency-key': 'order-7' };
    const a = await call('/v1/payments', { method: 'POST', body, headers });
    const b = await call('/v1/payments', { method: 'POST', body, headers });
    assert.equal(((await a.json()) as { id: string }).id, ((await b.json()) as { id: string }).id);
    assert.equal(b.headers.get('idempotent-replayed'), 'true');
    const c = await call('/v1/payments', { method: 'POST', body: body.replace('700', '800'), headers });
    assert.equal(c.status, 409);
  });

  it('returns clear validation errors', async () => {
    const res = await call('/v1/payments', { method: 'POST', body: JSON.stringify({ amount: -1, currency: 'XAF', phone: '+237670000000' }) });
    assert.equal(res.status, 400);
    assert.deepEqual(((await res.json()) as { error: { param: string } }).error.param, 'amount');
    assert.equal((await call('/v1/payments', { method: 'POST', body: '{oops' })).status, 400);
  });

  it('lets you approve a manual simulator payment', async () => {
    const res = await call('/v1/payments', { method: 'POST', body: JSON.stringify({ amount: 100, currency: 'XAF', phone: '+237670000009' }) });
    const tx = (await res.json()) as { id: string };
    const ok = await call(`/v1/simulator/transactions/${tx.id}/approve`, { method: 'POST' });
    assert.equal(((await ok.json()) as { status: string }).status, 'succeeded');
  });

  it('lists operators and scenarios', async () => {
    const ops = (await (await call('/v1/operators')).json()) as { data: unknown[] };
    assert.equal(ops.data.length, 6);
    const sc = (await (await call('/v1/simulator/scenarios')).json()) as { data: unknown[] };
    assert.equal(sc.data.length, 10);
  });

  it('serves the dashboard', async () => {
    const res = await call('/', { key: null });
    assert.equal(res.status, 200);
    assert.match(await res.text(), /Passerelle/);
  });
});

describe('simulated redirect checkout', () => {
  it('gives Wave payments a checkout page that confirms the payment', async () => {
    const { SimulatedNetwork } = await import('../src/simulator/simulator.js');
    const { Engine } = await import('../src/core/engine.js');
    const network = new SimulatedNetwork({ confirmDelayMs: 60_000 });
    const e = new Engine({ connectors: [network.connector('wave')], pollIntervalMs: 10 });
    const srv = createPasserelleServer({ engine: e, apiKey: KEY, simulator: network });
    const url = await listen(srv);
    network.options.publicUrl = url;
    try {
      const res = await fetch(`${url}/v1/payments`, {
        method: 'POST',
        headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ amount: 1000, currency: 'XOF', phone: '+221770000000', operator: 'wave' }),
      });
      const tx = (await res.json()) as { id: string; next_action: { url: string } };
      assert.equal(tx.next_action.url, `${url}/checkout/${tx.id}`);
      const page = await fetch(tx.next_action.url);
      assert.match(await page.text(), /Wave/);
      const ok = await fetch(`${url}/v1/simulator/transactions/${tx.id}/approve`, { method: 'POST', headers: { authorization: `Bearer ${KEY}` } });
      const done = (await ok.json()) as { status: string; next_action: unknown };
      assert.equal(done.status, 'succeeded');
      assert.equal(done.next_action, null);
    } finally {
      e.close();
      srv.close();
    }
  });
});
