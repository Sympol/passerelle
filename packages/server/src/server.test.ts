import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { after, before, describe, it, type TestContext } from 'node:test';
import { type Engine, MemoryStore, type PasserelleEvent, type Store, type Transaction, verifySignature } from '@nativia/passerelle-core';
import { SqliteStore } from '@nativia/passerelle-core/sqlite';
import { WebhookDispatcher } from './webhook-dispatcher.js';
import { createPasserelleServer } from './server.js';
import { simulatorRoutes } from '@nativia/passerelle-simulator';
import { fastEngine, listen } from '@nativia/passerelle-simulator/testing';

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
  const fe = fastEngine({ publishers: [webhooks] });
  engine = fe.engine;
  server = createPasserelleServer({
    engine,
    apiKey: KEY,
    routes: simulatorRoutes({ network: fe.network, engine, webhookLog: () => ({ deliveries: webhooks.deliveries, endpoints: webhooks.endpoints.map((e) => e.url) }) }),
    ui: {
      html: '<html><!--passerelle-config--><body>Passerelle</body></html>',
      checkoutHtml: '<html><!--passerelle-config--><body>Checkout</body></html>',
      assets: { '/app.js': { type: 'text/javascript', body: 'ok' } },
    },
  });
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
    assert.equal(sc.data.length, 14);
  });

  it('serves the dashboard app with its runtime config', async () => {
    const res = await call('/', { key: null });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /window.__PASSERELLE__=\{"apiKey":"sk_test_0123456789abcdef"\}/);
    assert.equal(await (await call('/app.js', { key: null })).text(), 'ok');
  });

  it('never gives the API key to the customer checkout page', async () => {
    const res = await call('/checkout/pay_x', { key: null });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.doesNotMatch(html, /sk_test/);
    assert.doesNotMatch(html, /__PASSERELLE__/);
  });

  it('shows customers a public view of a payment, with a masked number', async () => {
    const created = await call('/v1/payments', {
      method: 'POST',
      body: JSON.stringify({ amount: 100, currency: 'XAF', phone: '+237670000009', metadata: { internal: 'secret' } }),
    });
    const tx = (await created.json()) as { id: string };
    const res = await call(`/v1/checkout/${tx.id}`, { key: null });
    assert.equal(res.status, 200);
    const view = (await res.json()) as Record<string, unknown>;
    assert.equal(view.phone, '+237 6••••••09');
    assert.equal(view.metadata, undefined);
    assert.equal(view.operator_reference, undefined);
    const ok = await call(`/v1/simulator/checkout/${tx.id}/approve`, { method: 'POST', key: null });
    assert.deepEqual(await ok.json(), { status: 'succeeded' });
  });
});

describe('simulated redirect checkout', () => {
  it('gives Wave payments a checkout page that confirms the payment', async () => {
    const { SimulatedNetwork } = await import('@nativia/passerelle-simulator');
    const { Engine } = await import('@nativia/passerelle-core');
    const network = new SimulatedNetwork({ confirmDelayMs: 60_000 });
    const e = new Engine({ connectors: [network.connector('wave')], pollIntervalMs: 10 });
    const srv = createPasserelleServer({ engine: e, apiKey: KEY, routes: simulatorRoutes({ network, engine: e }) });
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

describe('Refunds over HTTP', () => {
  it('refunds a payment in part, lists its refunds and reads one', async () => {
    const created = (await (
      await call('/v1/payments', { method: 'POST', body: JSON.stringify({ amount: 3000, currency: 'XAF', phone: '+237670000000' }) })
    ).json()) as { id: string };
    for (let i = 0; i < 100 && (await engine.get(created.id)).status === 'pending'; i++) await new Promise((r) => setTimeout(r, 10));

    const res = await call(`/v1/payments/${created.id}/refunds`, {
      method: 'POST',
      headers: { 'idempotency-key': 'refund-http-1' },
      body: JSON.stringify({ amount: 1000, reason: 'Late delivery' }),
    });
    assert.equal(res.status, 201);
    const refund = (await res.json()) as { id: string; object: string; payment_id: string; amount: number };
    assert.equal(refund.object, 'refund');
    assert.equal(refund.payment_id, created.id);

    const replay = await call(`/v1/payments/${created.id}/refunds`, {
      method: 'POST',
      headers: { 'idempotency-key': 'refund-http-1' },
      body: JSON.stringify({ amount: 1000, reason: 'Late delivery' }),
    });
    assert.equal(replay.status, 200);
    assert.equal(replay.headers.get('idempotent-replayed'), 'true');

    const list = (await (await call(`/v1/payments/${created.id}/refunds`)).json()) as { data: { id: string }[] };
    assert.deepEqual(
      list.data.map((r) => r.id),
      [refund.id],
    );
    assert.equal(((await (await call(`/v1/refunds/${refund.id}`)).json()) as { id: string }).id, refund.id);
    assert.equal((await call(`/v1/payments/${refund.id}`)).status, 404);
    assert.equal((await call('/v1/refunds', { method: 'POST', body: '{}' })).status, 404);

    const payment = (await (await call(`/v1/payments/${created.id}`)).json()) as { amount_refunded: number };
    assert.equal(payment.amount_refunded, 1000);
    const tooMuch = await call(`/v1/payments/${created.id}/refunds`, { method: 'POST', body: JSON.stringify({ amount: 5000 }) });
    assert.equal(tooMuch.status, 400);
  });

  it('answers 404 to paths with extra segments, empty segments or a trailing slash, and creates nothing', async () => {
    const created = (await (
      await call('/v1/payments', { method: 'POST', body: JSON.stringify({ amount: 3000, currency: 'XAF', phone: '+237670000000' }) })
    ).json()) as { id: string };
    for (let i = 0; i < 100 && (await engine.get(created.id)).status === 'pending'; i++) await new Promise((r) => setTimeout(r, 10));
    const payments = async () => ((await (await call('/v1/payments?limit=1000')).json()) as { data: unknown[] }).data.length;
    const before = await payments();

    const refund = JSON.stringify({ amount: 1000 });
    for (const [method, path] of [
      ['POST', `/v1/payments/${created.id}/refunds/extra`],
      ['POST', `/v1/payments/${created.id}/refunds/`],
      ['GET', `/v1/payments/${created.id}/transitions/extra`],
      ['POST', '/v1/payments//refunds'],
      ['GET', `/v1/checkout/${created.id}//extra`],
      ['GET', '/v1/payments/'],
      ['GET', '/health/'],
    ] as const) {
      const res = await call(path, { method, ...(method === 'POST' ? { body: refund } : {}) });
      assert.equal(res.status, 404, `${method} ${path}`);
      assert.equal(((await res.json()) as { error: { type: string } }).error.type, 'not_found', `${method} ${path}`);
    }

    assert.deepEqual(((await (await call(`/v1/payments/${created.id}/refunds`)).json()) as { data: unknown[] }).data, []);
    assert.equal(await payments(), before);
  });
});

describe('accounts and history (ADR 0014, 0015)', () => {
  it('lists the transitions of a payment and scopes every route to the key account', async () => {
    const { handleApiRequest } = await import('./api.js');
    const { engine: shared } = fastEngine();
    const as = (account: string) => (method: string, url: string, body?: unknown) =>
      handleApiRequest(
        { engine: shared, apiKey: KEY, account },
        { method, url, headers: { authorization: `Bearer ${KEY}` }, body: body === undefined ? undefined : JSON.stringify(body) },
      );
    const a = as('acct_a');
    const b = as('acct_b');
    const created = await a('POST', '/v1/payments', { amount: 500, currency: 'XAF', phone: '+237670000000' });
    const tx = created.body as { id: string; account_id: string };
    assert.equal(tx.account_id, 'acct_a');

    const history = await a('GET', `/v1/payments/${tx.id}/transitions`);
    assert.equal(history.status, 200);
    const lines = (history.body as { data: { from: string | null; to: string; source: string }[] }).data;
    assert.deepEqual(lines[0], { ...lines[0], from: null, to: 'pending', source: 'api' });

    assert.equal((await b('GET', `/v1/payments/${tx.id}`)).status, 404);
    assert.equal((await b('GET', `/v1/payments/${tx.id}/transitions`)).status, 404);
    assert.equal((await b('POST', `/v1/payments/${tx.id}/refresh`)).status, 404);
    assert.deepEqual((await b('GET', '/v1/payments')).body, { object: 'list', data: [] });
    shared.close();
  });
});

describe('a webhook to an address that redirects', () => {
  /** Sends one event to `/hook`, which follows `route`, and says what `/final` got and what the dispatcher noted. */
  const deliver = async (route: Record<string, [number, string]>) => {
    const got: { method?: string; signed: boolean }[] = [];
    const shop = createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const [status, location] = route[req.url!] ?? [200];
        if (!location) got.push({ method: req.method, signed: verifySignature(body, String(req.headers['passerelle-signature']), 'whsec_x') });
        res.writeHead(status, location ? { location } : {}).end();
      });
    });
    const webhooks = new WebhookDispatcher({ endpoints: [{ url: `${await listen(shop)}/hook`, secret: 'whsec_x' }], retryDelaysMs: [] });
    webhooks.publish({ id: 'evt_1', type: 'payment.succeeded', data: {} } as PasserelleEvent);
    while (!webhooks.deliveries.length) await new Promise((r) => setTimeout(r, 5));
    webhooks.close();
    shop.close();
    return { got, ...webhooks.deliveries[0]! };
  };

  for (const status of [301, 302, 303])
    it(`${status} is a failure: following it would send an empty GET`, async () => {
      const { got, status: noted, error } = await deliver({ '/hook': [status, 'https://shop.example/hook?token=secret'] });
      assert.deepEqual(got, []);
      assert.equal(noted, status);
      assert.equal(error, `${status}, redirects to https://shop.example: configure the final address`);
    });

  for (const status of [307, 308])
    it(`${status} is followed with the event and its signature`, async () => {
      const { got, status: noted, error } = await deliver({ '/hook': [status, '/hook/'], '/hook/': [status, '/final'] });
      assert.deepEqual(got, [{ method: 'POST', signed: true }]);
      assert.deepEqual([noted, error], [200, null]);
    });

  it('never passes for delivered when it ends elsewhere than at an endpoint', async () => {
    for (const route of [{ '/hook': [308, '/old'], '/old': [301, '/final'] }, { '/hook': [308, '/hook'] }, { '/hook': [308, 'data:,ok'] }, { '/hook': [308, 'http://['] }] as Record<string, [number, string]>[]) {
      const { got, status, error } = await deliver(route);
      assert.deepEqual(got, [], JSON.stringify(route));
      assert.ok(error && status !== 200, JSON.stringify(route));
    }
  });
});

describe('webhooks wait in the store until they are accepted', () => {
  const until = async (ok: () => boolean, what: string) => {
    for (const end = performance.now() + 5000; !ok(); await new Promise((r) => setTimeout(r, 5))) if (performance.now() > end) assert.fail(what);
  };
  /** A shop that answers what `answer` says, and what it got. */
  const shop = async (t: TestContext, answer: (event: PasserelleEvent) => number | Promise<number>) => {
    const got: PasserelleEvent[] = [];
    const http = createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', async () => {
        const event = JSON.parse(body) as PasserelleEvent;
        got.push(event);
        res.writeHead(await answer(event)).end();
      });
    });
    t.after(() => {
      http.close();
      http.closeAllConnections();
    });
    return { got, url: await listen(http) };
  };
  const dispatcher = (urls: string[], retryDelaysMs?: number[]) => new WebhookDispatcher({ endpoints: urls.map((url) => ({ url, secret: 'whsec_x' })), retryDelaysMs });
  const tx = (id: string, status: Transaction['status']) => ({ id, object: 'payment', status, amount: 500, updated_at: '2026-12-22T10:00:00.000Z' }) as Transaction;
  /** Writes a change of status as a server that dies before it sends the event. */
  const crash = async (store: Store, from: WebhookDispatcher, id: string, status: Transaction['status'] = 'succeeded') => {
    await store.save(tx(id, 'pending'));
    await store.saveIfStatus(tx(id, status), 'pending', undefined, { eventId: `evt_${id}`, type: `payment.${status}` as PasserelleEvent['type'], targets: from.targets });
  };
  const waiting = (store: Store) => (store as unknown as { deliveries: Map<string, unknown> }).deliveries.size;

  it('a server that dies before it sends: another one tells the shop', async (t) => {
    t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: Date.now() });
    const store = new MemoryStore();
    const { got, url } = await shop(t, () => 200);
    await crash(store, dispatcher([url]), 'pay_1');
    const alive = dispatcher([url]);
    alive.start(store, alive.targets);
    t.mock.timers.tick(25_000);
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(got.length, 0, 'the first server may still be sending it');
    t.mock.timers.tick(5_000);
    await until(() => got.length === 1 && alive.deliveries.length === 1, 'not told');
    await alive.close();
    assert.deepEqual(got, [{ id: 'evt_pay_1', object: 'event', type: 'payment.succeeded', created_at: '2026-12-22T10:00:00.000Z', data: tx('pay_1', 'succeeded') }]);
    assert.equal(waiting(store), 0);
  });

  it('a restart while the shop is down: the event is the same, and arrives', async (t) => {
    const store = new MemoryStore();
    let up = false;
    const { got, url } = await shop(t, () => (up ? 200 : 503));
    const first = dispatcher([url], [600_000]);
    const { engine: before } = fastEngine({ store, publishers: [first] });
    await before.create('payment', { amount: 500, currency: 'XAF', phone: '+237670000000' });
    await until(() => first.deliveries.length === 1, 'not tried');
    await before.close();
    assert.equal(waiting(store), 1);

    t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: Date.now() });
    up = true;
    const second = dispatcher([url], [600_000]);
    const { engine: next } = fastEngine({ store, publishers: [second] });
    t.mock.timers.tick(605_000);
    await until(() => second.deliveries.length === 1, 'not told');
    await next.close();
    assert.equal(got.length, 2);
    assert.deepEqual(got[1], got[0]);
    assert.equal(waiting(store), 0);
  });

  it('never tells an older status once the payment moved on', async (t) => {
    t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: Date.now() });
    const store = new MemoryStore();
    const { got, url } = await shop(t, () => 200);
    const webhooks = dispatcher([url]);
    await crash(store, webhooks, 'pay_1', 'unconfirmed');
    await store.saveIfStatus(tx('pay_1', 'succeeded'), 'unconfirmed');
    await crash(store, webhooks, 'pay_2');
    webhooks.start(store, webhooks.targets);
    t.mock.timers.tick(30_000);
    await until(() => webhooks.deliveries.length === 1, 'not told');
    await webhooks.close();
    assert.deepEqual(got.map((e) => e.data.id), ['pay_2']);
    assert.equal(waiting(store), 0);
  });

  it('spares an endpoint that comes back, and one that hangs holds nobody else', async (t) => {
    t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: Date.now() });
    const store = new MemoryStore();
    let atOnce = 0;
    let most = 0;
    let release = () => {};
    const released = new Promise<void>((r) => (release = r));
    const slow = await shop(t, async () => {
      most = Math.max(most, ++atOnce);
      await released;
      atOnce--;
      return 200;
    });
    const fine = await shop(t, () => 200);
    const webhooks = dispatcher([slow.url, fine.url]);
    for (let i = 0; i < 70; i++) await crash(store, webhooks, `pay_${i}`);
    webhooks.start(store, webhooks.targets);
    t.mock.timers.tick(30_000);
    await until(() => fine.got.length === 70, 'the other endpoint waits');
    assert.equal(slow.got.length, 20);
    release();
    await until(() => slow.got.length === 70, 'the rest is not sent');
    await webhooks.close();
    assert.equal(most, 20);
    assert.equal(new Set(slow.got.map((e) => e.id)).size, 70);
    assert.equal(waiting(store), 0);
  });

  it('gives up after the last delay, and does not try again', async (t) => {
    t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: Date.now() });
    const store = new MemoryStore();
    const { got, url } = await shop(t, () => 500);
    const webhooks = dispatcher([url], [10_000]);
    const ends = t.mock.method(store, 'endDelivery');
    await crash(store, webhooks, 'pay_1');
    webhooks.start(store, webhooks.targets);
    t.mock.timers.tick(30_000);
    await until(() => webhooks.deliveries.length === 1, 'not tried');
    await new Promise((r) => setTimeout(r, 20));
    t.mock.timers.tick(3_600_000);
    await new Promise((r) => setTimeout(r, 50));
    await webhooks.close();
    assert.equal(got.length, 1);
    assert.deepEqual(ends.mock.calls.map((c) => c.arguments[1]), [Infinity], 'kept, no longer tried');
  });

  it('tries for 72 hours by default', () => {
    const delays = (dispatcher([]) as unknown as { retryDelays: number[] }).retryDelays;
    assert.ok(delays.reduce((a, b) => a + b, 0) >= 72 * 3_600_000);
  });

  it('closing waits for the try in progress, and sends nothing after', async (t) => {
    const store = new MemoryStore();
    const { got, url } = await shop(t, () => new Promise((r) => setTimeout(r, 100, 200)));
    const webhooks = dispatcher([url]);
    webhooks.start(store, webhooks.targets);
    await crash(store, webhooks, 'pay_1');
    const event = (id: string) => ({ id: `evt_${id}`, type: 'payment.succeeded', data: tx(id, 'succeeded') }) as PasserelleEvent;
    webhooks.publish(event('pay_1'));
    await webhooks.close();
    assert.equal(waiting(store), 0, 'its result is stored');
    webhooks.publish(event('pay_2'));
    await new Promise((r) => setTimeout(r, 50));
    assert.deepEqual(got.map((e) => e.data.id), ['pay_1']);
  });

  it('an event only goes to the address it was queued for, even when the settings change', async (t) => {
    t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: Date.now() });
    let up = false;
    const old = await shop(t, () => 200);
    const moved = await shop(t, () => (up ? 200 : 503));
    const store = new MemoryStore();
    const warned: string[] = [];
    const logger = { info() {}, warn: (m: string) => warned.push(m), error() {} };
    await crash(store, dispatcher([old.url]), 'pay_1');
    const { engine } = fastEngine({ store, publishers: [new WebhookDispatcher({ endpoints: [{ url: moved.url, secret: 'whsec_x' }], logger })] });
    await crash(store, dispatcher([moved.url]), 'pay_2');
    for (let i = 0; i < 8; i++) {
      t.mock.timers.tick(5_000);
      await new Promise((r) => setTimeout(r, 10));
    }
    assert.equal(old.got.length, 0);
    assert.deepEqual(warned.filter((m) => /configured/.test(m)), ['1 webhook(s) wait for an address that is no longer configured: they are not sent, unless it is configured again']);
    // During a deploy, a server with the old address does not take the events of the new one.
    const { engine: before } = fastEngine({ store, publishers: [dispatcher([old.url])] });
    t.mock.timers.tick(35_000);
    await until(() => old.got.length === 1 && waiting(store) === 1, 'the old address did not get its event');
    await before.close();
    up = true;
    t.mock.timers.tick(600_000);
    await until(() => waiting(store) === 0, 'the new address did not get its event');
    assert.equal(old.got.length, 1);
    await engine.close();
  });

  it('a slow store shortens the try, or leaves the event when another server may have it', async (t) => {
    t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: Date.now() });
    const store = new MemoryStore();
    const { got, url } = await shop(t, () => 200);
    const webhooks = new WebhookDispatcher({ endpoints: [{ url, secret: 'whsec_x' }], timeoutMs: 25_000 });
    await crash(store, webhooks, 'pay_1');
    const now = performance.now.bind(performance);
    let [late, shift] = [21_000, 0];
    t.mock.method(performance, 'now', () => now() + shift);
    const timeouts = t.mock.method(AbortSignal, 'timeout');
    const take = store.takeDeliveries.bind(store);
    store.takeDeliveries = async (...args) => {
      const taken = await take(...args);
      if (taken.length) shift += late;
      return taken;
    };
    webhooks.start(store, webhooks.targets);
    t.mock.timers.tick(30_000);
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(got.length, 0);
    late = 6_000;
    t.mock.timers.tick(30_000);
    await new Promise((r) => setTimeout(r, 10)); // `until` reads the clock that moves here
    await until(() => got.length === 1, 'not told');
    const ms = timeouts.mock.calls[0]!.arguments[0];
    assert.ok(ms > 18_000 && ms <= 19_000, `${ms}`);
    await webhooks.close();
  });

  it('an accepted event is not sent again because the store was busy', async (t) => {
    const store = new MemoryStore();
    const { got, url } = await shop(t, () => 200);
    const webhooks = dispatcher([url]);
    webhooks.start(store, webhooks.targets);
    await crash(store, webhooks, 'pay_1');
    const end = store.endDelivery.bind(store);
    let tries = 0;
    store.endDelivery = async (...args) => {
      if (++tries > 1) return end(...args);
      t.mock.timers.enable({ apis: ['setTimeout'] });
      throw new Error('database is locked');
    };
    webhooks.publish({ id: 'evt_pay_1', type: 'payment.succeeded', data: tx('pay_1', 'succeeded') } as PasserelleEvent);
    for (const end = performance.now() + 5000; !tries && performance.now() < end; ) await new Promise((r) => setImmediate(r));
    await new Promise((r) => setImmediate(r));
    t.mock.timers.tick(5_000);
    await webhooks.close();
    assert.deepEqual([tries, got.length, waiting(store)], [2, 1, 0]);
  });

  it('two dispatchers with the same address do not block the payment', async (t) => {
    const { got, url } = await shop(t, () => 200);
    const { engine: twice } = fastEngine({ store: new SqliteStore(':memory:'), publishers: [dispatcher([url]), dispatcher([url])] });
    await twice.create('payment', { amount: 500, currency: 'XAF', phone: '+237670000000' });
    await until(() => got.length === 2, 'not told');
    await twice.close();
    assert.equal(got[0]!.type, 'payment.succeeded');
    assert.equal(got[0]!.id, got[1]!.id);
  });

  it('without an engine that queues the event, tries again from memory', async (t) => {
    for (const behind of ['nothing', 'a wrapper that hides its targets']) {
      let answer = 500;
      const { got, url } = await shop(t, () => [answer, (answer = 200)][0]!);
      const webhooks = dispatcher([url], [10]);
      if (behind === 'nothing') webhooks.publish({ id: 'evt_1', type: 'payment.succeeded', data: tx('pay_1', 'succeeded') } as PasserelleEvent);
      else {
        const { engine: wrapped } = fastEngine({ publishers: [{ start: (s, targets) => webhooks.start(s, targets), publish: (e) => webhooks.publish(e) }] });
        t.after(() => wrapped.close());
        await wrapped.create('payment', { amount: 500, currency: 'XAF', phone: '+237670000000' });
      }
      await until(() => webhooks.deliveries.length === 2, `not tried again behind ${behind}`);
      await webhooks.close();
      assert.equal(got[1]!.id, got[0]!.id);
      assert.equal(webhooks.deliveries[0]!.status, 200);
    }
  });

  it('stores no address, gives up on an answer before another server may try, and starts with a wrong address', async (t) => {
    const twice = 'https://token.shop.example/hook?token=secret';
    const { targets } = dispatcher([twice, twice, 'not a url']);
    assert.equal(targets.length, 2);
    for (const target of targets) assert.match(target, /^[0-9a-f]{64}$/);

    const timeout = t.mock.method(AbortSignal, 'timeout');
    const { url } = await shop(t, () => 200);
    const webhooks = new WebhookDispatcher({ endpoints: [{ url, secret: 'whsec_x' }], timeoutMs: 60_000 });
    webhooks.publish({ id: 'evt_1', type: 'payment.succeeded', data: tx('pay_1', 'succeeded') } as PasserelleEvent);
    await webhooks.close();
    assert.deepEqual(timeout.mock.calls.map((c) => c.arguments[0]), [25_000]);
  });
});
