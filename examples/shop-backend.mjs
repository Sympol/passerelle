// Minimal shop backend that creates payments, no dependency.
// 1. npx @nativia/passerelle dev --forward-to http://localhost:3000/webhooks
// 2. node examples/shop-backend.mjs
// 3. Ask this backend to create a payment for the hard-coded order:
//    curl -s http://localhost:3000/payments -H "Content-Type: application/json" \
//      -d '{"order_id": "order-42", "amount": 500, "currency": "XAF", "phone": "+237670000000"}'
// 4. Three seconds later the simulated customer confirms, Passerelle sends a
//    signed payment.succeeded webhook here, and only then is the order paid:
//    curl -s http://localhost:3000/orders/order-42
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

export function createShopServer({
  passerelleUrl = process.env.PASSERELLE_URL ?? 'http://localhost:8787',
  // The secret key stays on your backend. It must never ship in a mobile app
  // or a web page: whoever holds it can create payments as you.
  secretKey = process.env.PASSERELLE_SECRET_KEY ?? 'sk_test_passerelle',
  webhookSecret = process.env.PASSERELLE_WEBHOOK_SECRET ?? 'whsec_test_passerelle',
  fetchImpl = fetch,
} = {}) {
  const seenEvents = new Set();
  // In a real shop this is your database. The amount lives here, on the
  // server: never trust an amount sent by the client, or anyone could pay
  // 1 for an order that costs 500.
  const orders = new Map([
    ['order-42', { id: 'order-42', amount: 500, currency: 'XAF', paid: false }],
  ]);
  // The current payment attempt per order: { number, finished, paymentId }.
  const attempts = new Map();
  // Payments a failed/expired webhook already ended. A webhook can arrive
  // before the create response that names its payment, so remember the id
  // and finish the attempt when that response lands.
  const finishedPayments = new Set();

  function verify(body, header) {
    const parts = Object.fromEntries((header ?? '').split(',').map((kv) => kv.split('=')));
    const t = Number(parts.t);
    if (!t || !parts.v1 || Math.abs(Date.now() / 1000 - t) > 300) return false;
    const expected = createHmac('sha256', webhookSecret).update(`${t}.${body}`).digest();
    const given = Buffer.from(parts.v1, 'hex');
    return given.length === expected.length && timingSafeEqual(given, expected);
  }

  function sendJson(res, status, value) {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(value));
  }

  async function createPayment(req, res) {
    let input;
    try {
      input = JSON.parse(await readBody(req));
    } catch {
      return sendJson(res, 400, { error: 'invalid_json' });
    }
    const order = orders.get(input.order_id);
    if (!order) return sendJson(res, 404, { error: 'unknown_order' });
    if (order.paid) return sendJson(res, 409, { error: 'already_paid' });
    // The client says what it wants to pay; the order says what it costs.
    // If they disagree, refuse instead of charging the client's amount.
    if (input.amount !== order.amount || input.currency !== order.currency) {
      return sendJson(res, 400, { error: 'amount_mismatch' });
    }
    if (typeof input.phone !== 'string' || input.phone === '') {
      return sendJson(res, 400, { error: 'missing_phone' });
    }

    // One idempotency key per payment attempt, not per order: a retry of
    // the same attempt (timeout, double tap) reuses its key, so Passerelle
    // returns the same payment instead of charging twice. But once that
    // payment has failed or expired, the next try is a new attempt with a
    // new key (order-42-1, then order-42-2): reusing the old key would
    // return the failed payment forever, and a different phone number
    // would only get an idempotency_conflict.
    let attempt = attempts.get(order.id);
    if (!attempt || attempt.finished) {
      attempt = { number: (attempt?.number ?? 0) + 1, finished: false };
      attempts.set(order.id, attempt);
    }

    let response;
    try {
      response = await fetchImpl(`${passerelleUrl}/v1/payments`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': `${order.id}-${attempt.number}`,
        },
        body: JSON.stringify({
          amount: order.amount,
          currency: order.currency,
          phone: input.phone,
          // Your order id comes back in the webhook, so you know which
          // order a payment belongs to.
          reference: order.id,
        }),
      });
    } catch {
      return sendJson(res, 502, { error: 'passerelle_unreachable' });
    }
    // Return the payment JSON unchanged: this is exactly what the Android
    // payment sheet expects from "your backend". Note the order is NOT paid
    // yet: a created payment is only pending until the customer confirms.
    const payment = await response.json();
    attempt.paymentId = payment.id;
    if (
      payment.status === 'failed' ||
      payment.status === 'expired' ||
      finishedPayments.has(payment.id)
    ) {
      attempt.finished = true;
    }
    return sendJson(res, response.status, payment);
  }

  async function handleWebhook(req, res) {
    const body = await readBody(req);
    // Anyone can POST to this URL, so only a valid signature proves the
    // event really came from Passerelle. This is the one place an order
    // becomes paid: never mark it paid from the client, which can lie or
    // simply lose its connection before telling you.
    if (!verify(body, req.headers['passerelle-signature'])) {
      return sendJson(res, 400, { error: 'bad_signature' });
    }
    const event = JSON.parse(body);
    if (seenEvents.has(event.id)) return sendJson(res, 200, { duplicate: true });
    seenEvents.add(event.id);
    if (event.type === 'payment.failed' || event.type === 'payment.expired') {
      // This payment is over: the customer may try again, and that new
      // attempt must get a new idempotency key (see createPayment). Only
      // end the current attempt when the event is about its payment: a
      // late webhook for an old attempt must not end the new one, or a
      // double tap would start a third payment for the same order.
      finishedPayments.add(event.data.id);
      const attempt = attempts.get(event.data.reference);
      if (attempt && event.data.id === attempt.paymentId) attempt.finished = true;
    }
    if (event.type === 'payment.succeeded') {
      const tx = event.data;
      const order = orders.get(tx.reference);
      if (order && tx.amount === order.amount && tx.currency === order.currency) {
        order.paid = true;
        console.log(`Order ${order.id} paid: ${tx.amount} ${tx.currency}`);
      }
    }
    return sendJson(res, 200, { received: true });
  }

  return createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'POST' && url.pathname === '/payments') {
      createPayment(req, res);
    } else if (req.method === 'POST' && url.pathname === '/webhooks') {
      handleWebhook(req, res);
    } else if (req.method === 'GET' && url.pathname.startsWith('/orders/')) {
      const order = orders.get(decodeURIComponent(url.pathname.slice('/orders/'.length)));
      if (!order) return sendJson(res, 404, { error: 'unknown_order' });
      return sendJson(res, 200, order);
    } else {
      return sendJson(res, 404, { error: 'not_found' });
    }
  });
}

function readBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => resolve(body));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 3000);
  createShopServer().listen(port, () =>
    console.log(`Listening on http://localhost:${port} (POST /payments, POST /webhooks)`),
  );
}
