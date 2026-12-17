import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createPasserelleServer, WebhookDispatcher } from '@nativia/passerelle-server';
import { simulatorRoutes } from '@nativia/passerelle-simulator';
import { fastEngine, listen } from '@nativia/passerelle-simulator/testing';
import { ApiError, type CreateTransaction, type Event, NetworkError, Passerelle, SignatureError, type Transaction, webhook } from './index.js';

const order: CreateTransaction = { amount: 500, currency: 'XAF', phone: '+237670000000' };

/** A client whose requests never leave: `sent` holds them, and each gets this answer. */
function offline(status: number, answer: unknown) {
  const sent: { url: string; init: RequestInit; headers: Record<string, string> }[] = [];
  const client = new Passerelle('https://pay.myshop.cm/', 'sk_test', {
    fetch: async (url, init = {}) => {
      sent.push({ url: String(url), init, headers: init.headers as Record<string, string> });
      return new Response(typeof answer === 'string' ? answer : JSON.stringify(answer), { status });
    },
  });
  return { client, sent };
}

function stop(server: Server) {
  server.close();
  server.closeAllConnections();
}

describe('client, without a server', () => {
  it('sends what the API expects', async () => {
    const { client, sent } = offline(201, { id: 'pay_1', operator: 'new_money' });
    const payment = await client.createPayment({ ...order, reference: undefined, metadata: { cart: '7é' }, idempotencyKey: 'CMD-1042-1' });
    assert.deepEqual(payment, { id: 'pay_1', operator: 'new_money' }, 'the JSON as it came, with values this version does not know');
    const [{ url, init, headers }] = sent as [(typeof sent)[0]];
    assert.deepEqual([init.method, url], ['POST', 'https://pay.myshop.cm/v1/payments']);
    assert.deepEqual([headers.authorization, headers['idempotency-key']], ['Bearer sk_test', 'CMD-1042-1']);
    assert.deepEqual(JSON.parse(String(init.body)), { ...order, metadata: { cart: '7é' } });
    assert.equal((init as { cache?: string }).cache, 'no-store');
  });

  it('refunds in full without a body, and escapes ids', async () => {
    const { client, sent } = offline(201, {});
    await client.createRefund('pay/1?');
    await client.listRefunds({ limit: 5 });
    assert.deepEqual(sent.map((s) => [s.url, s.init.body]), [
      ['https://pay.myshop.cm/v1/payments/pay%2F1%3F/refunds', '{}'],
      ['https://pay.myshop.cm/v1/refunds?limit=5', undefined],
    ]);
  });

  it('says why a call was refused, and keeps its key', async () => {
    const { client, sent } = offline(400, { error: { type: 'invalid_request', message: 'amount must be positive', param: 'amount' } });
    await assert.rejects(client.createPayment({ ...order, amount: 0 }), (e) => {
      assert.ok(e instanceof ApiError);
      assert.deepEqual([e.status, e.type, e.param, e.message], [400, 'invalid_request', 'amount', 'amount must be positive']);
      assert.equal(e.idempotencyKey, sent[0]?.headers['idempotency-key']);
      return true;
    });
    for (const [status, answer] of [[502, '<html>Bad gateway</html>'], [200, 'not json'], [500, '{"error":"text"}'], [200, '[]']] as const) {
      await assert.rejects(offline(status, answer).client.getPayment('pay_1'), (e) => e instanceof ApiError && e.status === status && e.type === null);
    }
  });

  it('keeps the key when the connection is cut, to call again without paying twice', async () => {
    await assert.rejects(new Passerelle('http://127.0.0.1:1', 'sk_test').createPayment(order), (e) => {
      assert.ok(e instanceof NetworkError);
      assert.match(String(e.idempotencyKey), /^[0-9a-f-]{36}$/);
      assert.match(e.message, /ECONNREFUSED|bad port/);
      return true;
    });
  });

  it('lets the signals of Next.js through', async () => {
    const signal = Object.assign(new Error('Dynamic server usage'), { digest: 'DYNAMIC_SERVER_USAGE' });
    const client = new Passerelle('https://pay.myshop.cm', 'sk_test', { fetch: async () => Promise.reject(signal) });
    await assert.rejects(client.getPayment('pay_1'), (e) => e === signal);
  });

  it('gives up after the timeout', async (t) => {
    const silent = createServer(() => {});
    t.after(() => stop(silent));
    const client = new Passerelle(await listen(silent), 'sk_test', { timeout: 50 });
    await assert.rejects(client.getPayment('pay_1'), NetworkError);
  });

  it('refuses keys that cannot work, before anything is sent', async () => {
    const { client, sent } = offline(201, {});
    for (const idempotencyKey of ['a\r\nX-Other: b', 'a\n', '', 'é', null as unknown as string, 42 as unknown as string]) {
      await assert.rejects(client.createPayment({ ...order, idempotencyKey }), TypeError);
    }
    assert.equal(sent.length, 0);
    for (const apiKey of ['', undefined as unknown as string, 'sk_live_secret\nx']) {
      assert.throws(() => new Passerelle('https://pay.myshop.cm', apiKey), (e: Error) => e instanceof TypeError && !e.message.includes('secret'));
    }
    assert.throws(() => new Passerelle(undefined as unknown as string, 'sk_test'), TypeError);
  });

  it('never follows a redirect with the secret key', async (t) => {
    const seen: unknown[] = [];
    const elsewhere = createServer((req, res) => {
      seen.push(req.url);
      res.writeHead(302, { location: '/stolen' }).end();
    });
    t.after(() => stop(elsewhere));
    const client = new Passerelle(await listen(elsewhere), 'sk_test');
    await assert.rejects(client.getPayment('pay_1'), (e) => e instanceof ApiError && e.status === 302);
    assert.deepEqual(seen, ['/v1/payments/pay_1']);
  });
});

describe('webhook', () => {
  const body = JSON.stringify({ id: 'evt_1', data: { reference: 'payé' } });

  it('reads a signed webhook, as text or bytes, with the old or the new secret', () => {
    for (const payload of [body, Buffer.from(body), new TextEncoder().encode(body)]) {
      assert.equal(webhook.parse(payload, webhook.sign(body, 'new'), ['old', 'new']).data.reference, 'payé');
    }
  });

  it('refuses the others', () => {
    const header = webhook.sign(body, 'whsec');
    assert.throws(() => webhook.parse(`${body} `, header, 'whsec'), SignatureError);
    assert.throws(() => webhook.parse(body, header, 'other'), SignatureError);
    assert.throws(() => webhook.parse(body, header, 'whsec', { tolerance: -1 }), SignatureError, 'too old');
    assert.throws(() => webhook.parse(body, undefined, 'whsec'), SignatureError);
  });

  it('refuses an empty secret, and a body already parsed', () => {
    for (const secret of ['', [], ['whsec', ''], undefined as unknown as string]) {
      assert.throws(() => webhook.parse(body, webhook.sign(body, ''), secret), /secret is empty/);
    }
    assert.throws(() => webhook.parse(JSON.parse(body), webhook.sign(body, 'whsec'), 'whsec'), /raw body/);
  });
});

describe('every call, against a real server', () => {
  const events: Event[] = [];
  let p: Passerelle;
  let close: () => void;

  before(async () => {
    const shop = createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c);
      events.push(webhook.parse(Buffer.concat(chunks), req.headers['passerelle-signature'] as string, 'whsec_shop'));
      res.writeHead(204).end();
    });
    const webhooks = new WebhookDispatcher({ endpoints: [{ url: await listen(shop), secret: 'whsec_shop' }] });
    const { engine, network } = fastEngine({ publishers: [webhooks] });
    network.options.publicUrl = 'https://pay.myshop.cm'; // gives Wave its customer page
    const routes = simulatorRoutes({ network, engine, webhookLog: () => ({ deliveries: webhooks.deliveries, endpoints: [] }) });
    const server = createPasserelleServer({ engine, apiKey: 'sk_test_0123456789abcdef', routes });
    p = new Passerelle(await listen(server), 'sk_test_0123456789abcdef');
    close = () => {
      engine.close();
      stop(server);
      stop(shop);
    };
  });
  after(() => close());

  async function settled(tx: Transaction): Promise<Transaction> {
    const read = { payment: p.getPayment, payout: p.getPayout, refund: p.getRefund }[tx.object];
    for (let i = 0; i < 100 && tx.status === 'pending'; i++) {
      await new Promise((r) => setTimeout(r, 20));
      tx = await read.call(p, tx.id);
    }
    return tx;
  }

  it('a payment, from the request to the refund', async () => {
    const asked = { amount: 15000, currency: 'XAF', phone: '+237670000000', reference: 'CMD-1042', metadata: { cart: '7é' }, idempotencyKey: 'CMD-1042-1' };
    const payment = await p.createPayment(asked);
    assert.deepEqual([payment.status, payment.operator, payment.metadata], ['pending', 'mtn_momo', { cart: '7é' }]);
    assert.equal((await p.createPayment(asked)).id, payment.id, 'the same key pays once');
    await assert.rejects(p.createPayment({ ...asked, amount: 1 }), (e) => e instanceof ApiError && e.type === 'idempotency_conflict');

    assert.equal((await settled(payment)).status, 'succeeded');
    assert.equal((await p.refreshPayment(payment.id)).status, 'succeeded');
    const [first] = await p.listPaymentTransitions(payment.id);
    assert.deepEqual([first?.from, first?.to], [null, 'pending']);
    assert.ok((await p.listPayments({ limit: 100 })).some((x) => x.id === payment.id));
    assert.ok(!(await p.getCheckout(payment.id)).phone.includes('670000000'));

    const refund = await settled(await p.createRefund(payment.id, { amount: 5000, reason: 'Article returned' }));
    assert.deepEqual([refund.status, refund.payment_id, refund.amount], ['succeeded', payment.id, 5000]);
    assert.equal((await p.getPayment(payment.id)).amount_refunded, 5000);
    assert.equal((await p.listPaymentRefunds(payment.id))[0]?.id, refund.id);
    assert.ok((await p.listRefunds()).some((x) => x.id === refund.id));
    assert.equal((await p.refreshRefund(refund.id)).id, refund.id);
    assert.ok((await p.listRefundTransitions(refund.id)).length);
    assert.equal((await p.createRefund(payment.id)).amount, 10000, 'without an amount, what is left');

    const told = events.find((e) => e.type === 'payment.succeeded' && e.data.id === payment.id);
    assert.equal(told?.data.reference, 'CMD-1042', 'the webhook of the server is read');
  });

  it('a payout', async () => {
    const payout = await settled(await p.createPayout({ ...order, amount: 2000 }));
    assert.deepEqual([payout.status, payout.object], ['succeeded', 'payout']);
    assert.ok((await p.listPayouts()).some((x) => x.id === payout.id));
    assert.equal((await p.refreshPayout(payout.id)).id, payout.id);
    assert.ok((await p.listPayoutTransitions(payout.id)).length);
  });

  it('a failure, and an operator with a page', async () => {
    const failed = await settled(await p.createPayment({ ...order, phone: '+237670000001' }));
    assert.deepEqual([failed.status, failed.failure_code], ['failed', 'insufficient_funds']);

    const wave = { amount: 500, currency: 'XOF', phone: '+221770000009', operator: 'wave' } as const;
    const [paid, refused] = [await p.createPayment(wave), await p.createPayment(wave)];
    assert.deepEqual(paid.next_action, { type: 'redirect', url: `https://pay.myshop.cm/checkout/${paid.id}` });
    assert.equal((await p.approveSimulated(paid.id)).status, 'succeeded');
    assert.equal((await p.declineSimulated(refused.id)).status, 'failed');
  });

  it('operators, scenarios, health, and a wrong key', async () => {
    assert.ok((await p.listOperators()).some((o) => o.operator === 'mtn_momo'));
    assert.ok((await p.listScenarios()).some((s) => s.suffix === '0001'));
    await p.health();
    await assert.rejects(p.getPayment('pay_none'), (e) => e instanceof ApiError && e.status === 404 && e.type === 'not_found');
  });
});
