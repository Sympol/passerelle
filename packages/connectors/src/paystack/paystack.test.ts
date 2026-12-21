import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Engine, silentLogger } from '@nativia/passerelle-core';
import type { ConnectorError, ConnectorRequest } from '@nativia/passerelle-core';
import { CONNECTOR_REGISTRY } from '../registry.generated.js';
import { PaystackConnector, failureCode, paystackConnectors, paystackReference } from './index.js';

type Handler = (init: RequestInit, url: URL) => Response;

function mockFetch(routes: Record<string, Handler>) {
  const calls: { url: URL; init: RequestInit; body: any }[] = [];
  const fn = (async (raw: string, init: RequestInit) => {
    const url = new URL(raw);
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ url, init, body });
    const key = `${init.method} ${url.pathname}`;
    const route = Object.entries(routes).find(([k]) => key.startsWith(k));
    if (!route) throw new Error(`unexpected ${key}`);
    return route[1](init, url);
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const req = (over: Partial<ConnectorRequest> = {}): ConnectorRequest => ({
  id: 'pay_01JTEST',
  kind: 'payment',
  amount: 1550,
  currency: 'GHS',
  phone: '+233540000000',
  description: 'Order 42',
  reference: 'order-42',
  ...over,
});

const config = { secretKey: 'sk_test_abc', customerEmail: 'payments@example.com' };
const charged = (status = 'pending', id = 4084084) =>
  Response.json({ status: true, message: 'Charge attempted', data: { id, reference: 'pay-01JTEST', status, amount: 1550, currency: 'GHS' } });
const verified = (data: Record<string, unknown>) =>
  Response.json({ status: true, message: 'Verification successful', data: { id: 4084084, reference: 'pay-01JTEST', amount: 1550, currency: 'GHS', ...data } });

describe('Paystack connector (aggregator, mobile money)', () => {
  it('sends a Ghana MTN MoMo charge with a reference Paystack accepts', async () => {
    const { fn, calls } = mockFetch({ 'POST /charge': () => charged() });
    const c = new PaystackConnector({ ...config, operator: 'mtn_momo', country: 'gh', fetch: fn });
    assert.equal(c.operator, 'mtn_momo');
    assert.deepEqual(c.currencies, ['GHS']);
    assert.equal(c.livemode, false, 'an sk_test_ key is the test mode');
    assert.equal(c.name, 'mtn_momo via Paystack (GH)');
    const r = await c.initiate(req());
    assert.deepEqual(r, { operatorReference: '4084084', status: 'pending' });
    const call = calls[0]!;
    assert.equal((call.init.headers as Record<string, string>).Authorization, 'Bearer sk_test_abc');
    assert.deepEqual(call.body, {
      email: 'payments@example.com',
      amount: 1550,
      currency: 'GHS',
      reference: 'pay-01JTEST',
      mobile_money: { phone: '0540000000', provider: 'mtn' },
      metadata: { reference: 'order-42' },
    });
  });

  it('uses the AirtelTigo provider in Ghana and M-Pesa in Kenya, and live keys are live', async () => {
    const { fn, calls } = mockFetch({ 'POST /charge': () => charged() });
    const gh = new PaystackConnector({ secretKey: 'sk_live_x', customerEmail: 'a@example.com', operator: 'airtel_money', country: 'GH', fetch: fn });
    assert.equal(gh.livemode, true);
    await gh.initiate(req({ reference: null }));
    assert.equal(calls[0]!.body.mobile_money.provider, 'atl');
    assert.equal(calls[0]!.body.mobile_money.phone, '0540000000', 'Ghana in local form');
    assert.equal(calls[0]!.body.metadata, undefined);

    const ke = new PaystackConnector({ ...config, operator: 'mpesa', country: 'KE', fetch: fn });
    assert.deepEqual(ke.currencies, ['KES']);
    await ke.initiate(req({ currency: 'KES', amount: 2500, phone: '+254722000000' }));
    assert.equal(calls[1]!.body.mobile_money.provider, 'mpesa');
    assert.equal(calls[1]!.body.mobile_money.phone, '+254722000000', 'Kenya with its country code and +');
    assert.equal(calls[1]!.body.currency, 'KES');
  });

  it('refuses an operator or country the registry does not list', () => {
    assert.throws(() => new PaystackConnector({ ...config, operator: 'orange_money', country: 'GH', fetch: mockFetch({}).fn }), /does not carry orange_money in GH/);
    assert.throws(() => new PaystackConnector({ ...config, operator: 'mpesa', country: 'CM', fetch: mockFetch({}).fn }), /does not carry mpesa in CM/);
  });

  it('builds one connector per registry operator, and one per requested operator', () => {
    const all = paystackConnectors({ ...config, country: 'GH', fetch: mockFetch({}).fn });
    assert.deepEqual(all.map((c) => c.operator), ['mtn_momo', 'airtel_money']);
    const one = paystackConnectors({ ...config, country: 'KE', operators: ['mpesa'], fetch: mockFetch({}).fn });
    assert.deepEqual(one.map((c) => c.name), ['mpesa via Paystack (KE)']);
    assert.throws(() => paystackConnectors({ ...config, country: 'CM', fetch: mockFetch({}).fn }), /no operator for CM/);
  });

  it('every route of the registry builds a connector', () => {
    const entry = CONNECTOR_REGISTRY.find((e) => e.id === 'paystack');
    assert.ok(entry, 'paystack is in the registry');
    for (const route of entry.routes) {
      for (const operator of route.operators) {
        const c = new PaystackConnector({ ...config, operator, country: route.country!, fetch: mockFetch({}).fn });
        assert.deepEqual(c.currencies, [route.currency]);
      }
    }
  });

  it('turns our id into a reference Paystack accepts, the same one for create and lookup', () => {
    assert.equal(paystackReference('pay_01JTEST'), 'pay-01JTEST');
    assert.match(paystackReference('pay_01J.x=y'), /^[A-Za-z0-9.=-]+$/);
  });

  it('maps every verified status, checking the amount and currency before success', async () => {
    let answer: Response = verified({ status: 'success' });
    const { fn } = mockFetch({ 'GET /transaction/verify/': () => answer });
    const c = new PaystackConnector({ ...config, operator: 'mtn_momo', country: 'GH', fetch: fn });
    assert.deepEqual(await c.findByRequestId(req()), { operatorReference: '4084084', status: 'succeeded' });

    answer = verified({ status: 'success', amount: 2000 });
    assert.deepEqual(await c.findByRequestId(req()), { operatorReference: '4084084', status: 'succeeded' }, 'a higher amount still succeeds');

    answer = verified({ status: 'success', amount: 1000 });
    const short = await c.findByRequestId(req());
    assert.equal(short?.status, 'failed', 'a lower amount is not a payment');
    assert.equal(short?.failureCode, 'operator_error');
    assert.match(short?.failureMessage ?? '', /10\.00 GHS, expected 15\.50 GHS/);

    answer = verified({ status: 'success', amount: undefined });
    assert.equal((await c.findByRequestId(req()))?.status, 'failed', 'a missing amount is not a payment');

    answer = verified({ status: 'success', currency: 'NGN' });
    assert.equal((await c.findByRequestId(req()))?.status, 'failed', 'a different currency is not a payment');

    answer = verified({ status: 'failed', gateway_response: 'Insufficient funds' });
    assert.deepEqual(await c.findByRequestId(req()), {
      operatorReference: '4084084',
      status: 'failed',
      failureCode: 'insufficient_funds',
      failureMessage: 'Insufficient funds',
    });

    answer = verified({ status: 'reversed', gateway_response: 'Transaction reversed' });
    assert.equal((await c.findByRequestId(req()))?.status, 'failed');

    for (const status of ['abandoned', 'ongoing', 'pending', 'queued', 'processing', 'brand-new-status']) {
      answer = verified({ status });
      assert.deepEqual(await c.findByRequestId(req()), { operatorReference: '4084084', status: 'pending' }, status);
    }
  });

  it('keeps a charge pending until Paystack knows it, and finds a lost one by our reference', async () => {
    let known = false;
    const { fn, calls } = mockFetch({
      'POST /charge': () => {
        throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });
      },
      'GET /transaction/verify/': () =>
        known ? verified({ status: 'pending' }) : Response.json({ status: false, message: 'Transaction reference not found' }, { status: 400 }),
    });
    const c = new PaystackConnector({ ...config, operator: 'mtn_momo', country: 'GH', fetch: fn });
    await assert.rejects(c.initiate(req()), (e: ConnectorError) => e.retryable && e.maybeReceived);
    assert.equal((c as { idempotentInitiate?: boolean }).idempotentInitiate, undefined, 'the engine never retries a charge');
    assert.equal(await c.findByRequestId(req()), null);
    assert.deepEqual(await c.getStatus(req(), 'pay_01JTEST'), { operatorReference: 'pay_01JTEST', status: 'pending' });
    assert.equal(calls.at(-1)!.url.pathname, '/transaction/verify/pay-01JTEST', 'lookups use the same reference as the charge');
    known = true;
    assert.deepEqual(await c.findByRequestId(req()), { operatorReference: '4084084', status: 'pending' });
  });

  it('marks server errors as retryable and refusals as final', async () => {
    let answer: Response = new Response('busy', { status: 503 });
    const { fn } = mockFetch({ 'POST /charge': () => answer });
    const c = new PaystackConnector({ ...config, operator: 'mtn_momo', country: 'GH', fetch: fn });
    await assert.rejects(c.initiate(req()), (e: ConnectorError) => e.retryable && e.maybeReceived, 'a 5xx may come after the customer was prompted');
    answer = new Response('slow down', { status: 429 });
    await assert.rejects(c.initiate(req()), (e: ConnectorError) => e.retryable && !e.maybeReceived, 'a 429 was not processed');
    answer = Response.json({ status: false, message: 'Invalid phone number' }, { status: 400 });
    await assert.rejects(c.initiate(req()), (e: ConnectorError) => !e.retryable && /400/.test(e.message));
    answer = Response.json({ status: false, message: 'Duplicate Transaction Reference', code: 'duplicate_reference' });
    await assert.rejects(c.initiate(req()), (e: ConnectorError) => !e.retryable && e.maybeReceived && /Duplicate/.test(e.message));
    answer = Response.json({ status: false, message: 'Duplicate Transaction Reference' }, { status: 400 });
    await assert.rejects(c.initiate(req()), (e: ConnectorError) => !e.retryable && e.maybeReceived);
  });

  it('maps gateway reasons to failure codes and keeps unknown ones as operator_error', () => {
    assert.equal(failureCode('Transaction declined by customer'), 'rejected_by_user');
    assert.equal(failureCode('Request timed out'), 'timeout');
    assert.equal(failureCode('Something new'), 'operator_error');
    assert.equal(failureCode(undefined), 'operator_error');
  });

  it('refuses payouts and refunds for now', async () => {
    const c = new PaystackConnector({ ...config, operator: 'mtn_momo', country: 'GH', fetch: mockFetch({}).fn });
    assert.equal(c.supportsPayouts, false);
    await assert.rejects(c.initiate(req({ kind: 'payout' })), /payout is not supported/);
  });

  it('runs end to end in the engine: pending, then succeeded', async () => {
    let polls = 0;
    const { fn } = mockFetch({
      'POST /charge': () => charged('pending', 7),
      'GET /transaction/verify/': (_init, url) => {
        polls++;
        const reference = decodeURIComponent(url.pathname.split('/').pop() ?? '');
        return polls < 2
          ? verified({ id: 7, reference, status: 'pending' })
          : verified({ id: 7, reference, status: 'success', amount: 2500, currency: 'KES' });
      },
    });
    const engine = new Engine({
      connectors: paystackConnectors({ ...config, country: 'KE', fetch: fn }),
      logger: silentLogger,
      pollIntervalMs: 5,
      maxPollIntervalMs: 10,
    });
    const { transaction } = await engine.execute('payment', { amount: 2500, currency: 'KES', phone: '+254700000000', operator: 'mpesa' });
    assert.equal(transaction.status, 'pending');
    const deadline = Date.now() + 2000;
    let tx = transaction;
    while (tx.status === 'pending' && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 10));
      tx = await engine.get(transaction.id);
    }
    engine.close();
    assert.equal(tx.status, 'succeeded');
    assert.equal(tx.operator_reference, '7');
  });
});
