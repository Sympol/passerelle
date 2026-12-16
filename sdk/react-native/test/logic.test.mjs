import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { describe, test } from 'node:test';
import { httpPaymentBackend } from '../dist/backend.js';
import { editedDigits, groupDigits } from '../dist/design/components/phoneField/primitives/digitGroups.js';
import { GENERIC_ERROR, PaymentSheetController } from '../dist/feature/paymentSheet/presentation/paymentSheetController.js';
import { currencyLabel, formatAmount } from '../dist/money.js';
import { isFinal, paymentFromJson } from '../dist/payment.js';
import { COUNTRIES, detectOperator, nationalDigits } from '../dist/phone.js';
import { checkout, error, fakeBackend, payment } from './support.mjs';

const { cameroon, ivoryCoast, kenya } = COUNTRIES;

test('amounts read the way customers read them', () => {
  assert.equal(formatAmount(15000, 'XAF', true), '15 000');
  assert.equal(formatAmount(150000, 'KES', true), '1 500,00');
  assert.equal(formatAmount(150000, 'KES', false), '1,500.00');
  assert.equal(formatAmount(1234567, 'XOF', false), '1,234,567');
  assert.equal(formatAmount(-5, 'USD', false), '-0.05');
  assert.equal(currencyLabel('xof'), 'FCFA');
});

test('phone: keeps national digits, drops the calling code and the Kenyan trunk zero', () => {
  assert.equal(nationalDigits('+237 6 70 00 00 00', cameroon), '670000000');
  assert.equal(nationalDigits('0712345678', kenya), '712345678');
  assert.equal(nationalDigits('6700000001234', cameroon), '670000000');
});

test('phone: groups digits and detects operators by prefix', () => {
  assert.equal(groupDigits('670000000', cameroon.groups), '6 70 00 00 00');
  assert.equal(groupDigits('0701', ivoryCoast.groups), '07 01');
  assert.equal(detectOperator('670', cameroon), 'mtn_momo');
  assert.equal(detectOperator('655', cameroon), 'orange_money');
  assert.equal(detectOperator('07', ivoryCoast), 'orange_money');
  assert.equal(detectOperator('712', kenya), null);
});

test('phone: deleting a space the field added deletes the digit before it', () => {
  assert.equal(editedDigits('6 70 00', '6 70 0'), '6700');
  assert.equal(editedDigits('6 70 00', '6 7000'), '6700');
  assert.equal(editedDigits('6 70', '670'), '70');
  assert.equal(editedDigits('6 70', '6 701'), '6701');
  assert.equal(editedDigits('', '+237 670 00 00 00'), '237670000000');
});

test('payment: reads the JSON Passerelle returns, refuses anything else', () => {
  const p = paymentFromJson({
    id: 'pay_1',
    amount: 15000,
    currency: 'XAF',
    operator: 'wave',
    phone: '+221 7•• ••• •00',
    status: 'pending',
    failure_code: null,
    next_action: { type: 'redirect', url: 'https://pay.wave.com/x' },
    expires_at: '2026-12-15T09:05:00.000Z',
  });
  assert.equal(p.operator, 'wave');
  assert.equal(p.redirectUrl, 'https://pay.wave.com/x');
  assert.equal(p.expiresAt.getTime(), Date.UTC(2026, 11, 15, 9, 5));
  assert.equal(paymentFromJson({ id: 'p', amount: 1, currency: 'XAF', status: 'new-one', operator: 'toString' }).status, 'pending');
  assert.equal(paymentFromJson({ id: 'p', amount: 1, currency: 'XAF', operator: 'toString' }).operator, null);
  assert.throws(() => paymentFromJson({ error: 'nope' }), TypeError);
  assert.equal(isFinal('unconfirmed'), false);
});

describe('controller', () => {
  const make = (backend, more) => new PaymentSheetController({ checkout, backend, firstPollMs: 0, maxPollMs: 0, ...more });
  const record = (c) => {
    const seen = [];
    c.subscribe(() => seen.push(c.getState()));
    return seen;
  };

  test('detects the operator, then pays and follows the payment to the end', async () => {
    const backend = fakeBackend({ reads: [payment('pending'), payment('succeeded')] });
    const c = make(backend);
    await c.pay();
    assert.equal(backend.requests.length, 0, 'nothing is sent while the form is incomplete');
    c.typeNumber('6 70 00 00 00');
    assert.equal(c.getState().operator, 'mtn_momo');
    await Promise.all([c.pay(), c.pay()]);
    assert.deepEqual(backend.requests, [{ amount: 15000, currency: 'XAF', phone: '+237670000000', operator: 'mtn_momo', reference: 'CMD-1042' }]);
    assert.equal(c.getState().step, 'done');
    assert.equal(c.payment.status, 'succeeded');
  });

  test('a failed creation goes back to the form with the number kept', async () => {
    for (const [thrown, shown] of [
      [error('HTTP 502'), GENERIC_ERROR],
      [new TypeError('a bug in the app'), GENERIC_ERROR],
      [error('HTTP 422', { customerMessage: 'Numéro bloqué' }), 'Numéro bloqué'],
    ]) {
      const c = make(fakeBackend({ created: thrown }));
      c.typeNumber('690000000');
      await c.pay();
      assert.deepEqual(c.getState(), { step: 'entering', operator: 'orange_money', digits: '690000000', error: shown });
    }
  });

  test('a failed status read is shown as offline, never as a failure', async () => {
    const c = make(fakeBackend({ reads: [error('timeout'), payment('failed', { failureCode: 'insufficient_funds' })] }));
    const seen = record(c);
    c.typeNumber('670000000');
    await c.pay();
    assert.ok(seen.some((s) => s.offline));
    assert.equal(c.payment.status, 'failed');
    c.retry();
    assert.equal(c.getState().digits, '670000000');
  });

  test('an unconfirmed payment is still followed until the operator answers', async () => {
    const c = make(fakeBackend({ reads: [payment('unconfirmed'), payment('succeeded')] }));
    const seen = record(c);
    c.typeNumber('670000000');
    await c.pay();
    assert.ok(seen.some((s) => s.step === 'waiting' && s.payment.status === 'unconfirmed'));
    assert.equal(c.payment.status, 'succeeded');
  });

  test('counts down to the expiry, checks at once when asked, and stays silent once stopped', async () => {
    const now = Date.UTC(2026, 11, 15, 9);
    const created = payment('pending', { expiresAt: new Date(now + 240_000) });
    const c = make(fakeBackend({ created, reads: [{ ...created, status: 'succeeded' }] }), { now: () => now, firstPollMs: 50 });
    c.typeNumber('670000000');
    const paying = c.pay();
    await new Promise(setImmediate);
    assert.equal(c.getState().secondsLeft, 240);
    await c.refreshNow();
    assert.equal(c.getState().step, 'done');
    await paying;

    const left = make(fakeBackend({ reads: [payment('succeeded')] }));
    left.typeNumber('670000000');
    const followed = left.pay();
    await Promise.resolve();
    left.stop();
    await followed;
    assert.notEqual(left.getState().step, 'done');
  });
});

test('http backend: sends your headers, reads the public checkout, tells what can be retried', async (t) => {
  const seen = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      seen.push({ method: req.method, url: req.url, auth: req.headers.authorization, body });
      const status = req.url.includes('down') ? 503 : req.url.includes('refused') ? 422 : 200;
      res.writeHead(status).end(JSON.stringify(status === 200 ? { id: 'a/b', amount: 1, currency: 'XAF', status: 'pending' } : { error: { message: 'no' } }));
    });
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = { amount: 1, currency: 'XAF', phone: '+237670000000', operator: 'mtn_momo' };
  const backend = httpPaymentBackend({ createUrl: `${base}/pay`, passerelleUrl: `${base}/`, headers: async () => ({ Authorization: 'Bearer t' }) });
  const p = await backend.createPayment(request);
  await backend.getPayment(p.id);
  assert.deepEqual(seen, [
    { method: 'POST', url: '/pay', auth: 'Bearer t', body: JSON.stringify(request) },
    { method: 'GET', url: '/v1/checkout/a%2Fb', auth: 'Bearer t', body: '' },
  ]);
  const failing = httpPaymentBackend({ createUrl: `${base}/down`, statusUrl: () => `${base}/refused` });
  await assert.rejects(failing.createPayment(request), { name: 'PaymentError', message: 'HTTP 503: no', retryable: true });
  await assert.rejects(failing.getPayment('x'), { message: 'HTTP 422: no', retryable: false });
});
