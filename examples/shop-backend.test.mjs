import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import { createShopServer } from './shop-backend.mjs';

const WEBHOOK_SECRET = 'whsec_test_passerelle';

async function withServer(fetchImpl, run) {
  const server = createShopServer({
    passerelleUrl: 'http://passerelle.test',
    secretKey: 'sk_test_passerelle',
    webhookSecret: WEBHOOK_SECRET,
    fetchImpl,
  });
  await new Promise((resolve) => server.listen(0, resolve));
  try {
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    server.close();
  }
}

function signedWebhook(body) {
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac('sha256', WEBHOOK_SECRET).update(`${t}.${body}`).digest('hex');
  return `t=${t},v1=${v1}`;
}

test('refuses an amount that does not match the order, without calling Passerelle', async () => {
  let calls = 0;
  await withServer(
    async () => {
      calls += 1;
      throw new Error('must not be called');
    },
    async (base) => {
      const res = await fetch(`${base}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: 'order-42',
          amount: 1,
          currency: 'XAF',
          phone: '+237670000000',
        }),
      });
      assert.equal(res.status, 400);
      assert.equal(calls, 0);
    },
  );
});

test('creates the payment with the secret key and an idempotency key, returns it unchanged', async () => {
  const payment = { id: 'pay_123', object: 'payment', status: 'pending', reference: 'order-42' };
  let seen;
  await withServer(
    async (url, init) => {
      seen = { url, init };
      return { status: 201, json: async () => payment };
    },
    async (base) => {
      const res = await fetch(`${base}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: 'order-42',
          amount: 500,
          currency: 'XAF',
          phone: '+237670000000',
        }),
      });
      assert.equal(res.status, 201);
      assert.deepEqual(await res.json(), payment);
      assert.equal(seen.url, 'http://passerelle.test/v1/payments');
      assert.equal(seen.init.headers.Authorization, 'Bearer sk_test_passerelle');
      assert.equal(seen.init.headers['Idempotency-Key'], 'order-42-1');
      assert.deepEqual(JSON.parse(seen.init.body), {
        amount: 500,
        currency: 'XAF',
        phone: '+237670000000',
        reference: 'order-42',
      });
      // Creating a payment does not pay the order.
      const order = await (await fetch(`${base}/orders/order-42`)).json();
      assert.equal(order.paid, false);
    },
  );
});

async function postPayment(base, phone) {
  return fetch(`${base}/payments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ order_id: 'order-42', amount: 500, currency: 'XAF', phone }),
  });
}

let eventCount = 0;
async function postWebhook(base, type, paymentId) {
  eventCount += 1;
  const body = JSON.stringify({
    id: `evt_${eventCount}`,
    type,
    data: { id: paymentId, amount: 500, currency: 'XAF', reference: 'order-42' },
  });
  return fetch(`${base}/webhooks`, {
    method: 'POST',
    headers: { 'passerelle-signature': signedWebhook(body) },
    body,
  });
}

test('a failed first payment can be retried with a new attempt key, then succeed', async () => {
  const keys = [];
  await withServer(
    async (_url, init) => {
      keys.push(init.headers['Idempotency-Key']);
      return { status: 201, json: async () => ({ id: `pay_${keys.length}`, status: 'pending' }) };
    },
    async (base) => {
      // First attempt, with a number that has insufficient funds: it fails.
      assert.equal((await postPayment(base, '+237670000001')).status, 201);
      assert.equal((await postWebhook(base, 'payment.failed', 'pay_1')).status, 200);
      assert.equal((await (await fetch(`${base}/orders/order-42`)).json()).paid, false);

      // Paying again is a new attempt, so it gets a new key and the new
      // number is accepted instead of an idempotency_conflict. A double
      // tap retrying that same attempt keeps its key.
      assert.equal((await postPayment(base, '+237670000000')).status, 201);
      assert.equal((await postPayment(base, '+237670000000')).status, 201);
      assert.deepEqual(keys, ['order-42-1', 'order-42-2', 'order-42-2']);

      assert.equal((await postWebhook(base, 'payment.succeeded', 'pay_2')).status, 200);
      assert.equal((await (await fetch(`${base}/orders/order-42`)).json()).paid, true);
    },
  );
});

test('marks the order paid only from a signed payment.succeeded webhook', async () => {
  await withServer(
    async () => ({ status: 201, json: async () => ({ id: 'pay_123', status: 'pending' }) }),
    async (base) => {
      const body = JSON.stringify({
        id: 'evt_1',
        type: 'payment.succeeded',
        data: { amount: 500, currency: 'XAF', reference: 'order-42' },
      });
      const forged = await fetch(`${base}/webhooks`, {
        method: 'POST',
        headers: { 'passerelle-signature': 't=1,v1=00' },
        body,
      });
      assert.equal(forged.status, 400);
      assert.equal((await (await fetch(`${base}/orders/order-42`)).json()).paid, false);

      const res = await fetch(`${base}/webhooks`, {
        method: 'POST',
        headers: { 'passerelle-signature': signedWebhook(body) },
        body,
      });
      assert.equal(res.status, 200);
      assert.equal((await (await fetch(`${base}/orders/order-42`)).json()).paid, true);
    },
  );
});

test('a late failed webhook for an old attempt does not end the current one', async () => {
  const keys = [];
  await withServer(
    async (_url, init) => {
      keys.push(init.headers['Idempotency-Key']);
      // The first payment fails at once (no account): the create response
      // already says failed, and a payment.failed webhook follows it.
      const status = keys.length === 1 ? 'failed' : 'pending';
      return { status: 201, json: async () => ({ id: `pay_${keys.length}`, status }) };
    },
    async (base) => {
      assert.equal((await postPayment(base, '+237670000006')).status, 201);
      // The customer pays again before that webhook arrives: attempt 2.
      assert.equal((await postPayment(base, '+237670000000')).status, 201);
      // Now the late webhook for attempt 1 lands. It must not end
      // attempt 2, so a double tap reuses attempt 2's key instead of
      // creating a third pending payment for the order.
      assert.equal((await postWebhook(base, 'payment.failed', 'pay_1')).status, 200);
      assert.equal((await postPayment(base, '+237670000000')).status, 201);
      assert.deepEqual(keys, ['order-42-1', 'order-42-2', 'order-42-2']);
    },
  );
});
