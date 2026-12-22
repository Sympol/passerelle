import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Engine, silentLogger } from '@nativia/passerelle-core';
import type { ConnectorError, ConnectorRequest } from '@nativia/passerelle-core';
import { CONNECTOR_REGISTRY } from '../registry.generated.js';
import { FlutterwaveConnector, failureCode, flutterwaveConnectors } from './index.js';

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
  id: 'pay_TEST',
  kind: 'payment',
  amount: 5000,
  currency: 'XAF',
  phone: '+237670000000',
  description: 'Order 42',
  reference: 'order-42',
  ...over,
});

const config = { secretKey: 'FLWSECK_TEST-abc', customerEmail: 'payments@example.com' };
const pending = (id = 4193429) => Response.json({ status: 'success', message: 'Charge initiated', data: { id, tx_ref: 'pay_TEST', status: 'pending' } });
const verified = (data: Record<string, unknown>) => Response.json({ status: 'success', message: 'Transaction fetched successfully', data: { id: 4193429, tx_ref: 'pay_TEST', ...data } });

describe('Flutterwave connector (aggregator, mobile money)', () => {
  it('sends a francophone mobile money charge with our id as tx_ref', async () => {
    const { fn, calls } = mockFetch({ 'POST /v3/charges': () => pending() });
    const c = new FlutterwaveConnector({ ...config, operator: 'mtn_momo', country: 'cm', fetch: fn });
    assert.equal(c.operator, 'mtn_momo');
    assert.deepEqual(c.currencies, ['XAF']);
    assert.equal(c.livemode, false, 'a FLWSECK_TEST key is the test mode');
    const r = await c.initiate(req());
    assert.deepEqual(r, { operatorReference: '4193429', status: 'pending' });
    const call = calls[0]!;
    assert.equal(call.url.searchParams.get('type'), 'mobile_money_franco');
    assert.equal((call.init.headers as Record<string, string>).Authorization, 'Bearer FLWSECK_TEST-abc');
    assert.deepEqual(call.body, {
      tx_ref: 'pay_TEST',
      amount: '5000',
      currency: 'XAF',
      email: 'payments@example.com',
      phone_number: '237670000000',
      country: 'CM',
      network: 'MTN',
      meta: { reference: 'order-42' },
    });
  });

  it('gives the network where Flutterwave needs it, and returns the authorization page', async () => {
    const { fn, calls } = mockFetch({
      'POST /v3/charges': () =>
        Response.json({ status: 'success', message: 'Charge initiated', meta: { authorization: { mode: 'redirect', redirect: 'https://checkout.flutterwave.com/captcha/verify/1' } } }),
    });
    const c = new FlutterwaveConnector({ ...config, secretKey: 'FLWSECK-live', operator: 'airtel_money', country: 'GH', redirectUrl: 'https://shop/back', fetch: fn });
    assert.equal(c.livemode, true);
    const r = await c.initiate(req({ currency: 'GHS', amount: 1550, phone: '+233540000000', reference: null }));
    assert.deepEqual(r, { operatorReference: 'pay_TEST', status: 'pending', redirectUrl: 'https://checkout.flutterwave.com/captcha/verify/1' });
    const call = calls[0]!;
    assert.equal(call.url.searchParams.get('type'), 'mobile_money_ghana');
    assert.equal(call.body.amount, '15.50', 'GHS has 2 decimals');
    assert.equal(call.body.network, 'TIGO');
    assert.equal(call.body.redirect_url, 'https://shop/back');
    assert.equal(call.body.country, undefined, 'only francophone charges take a country');
  });

  it('returns the payment link of francophone charges, whatever its field and mode are called', async () => {
    let authorization: Record<string, unknown> = {};
    const { fn, calls } = mockFetch({
      'POST /v3/charges': () => Response.json({ status: 'success', message: 'Charge initiated', data: { id: 9823075, status: 'pending' }, meta: { authorization } }),
    });
    const senegal = new FlutterwaveConnector({ ...config, operator: 'orange_money', country: 'SN', fetch: fn });
    const link = 'https://api.flutterwave.com/completemobilemoneysn?transactionreference=URF_1';
    for (const mode of ['redirect', 'redirecturl']) {
      authorization = { mode, redirect_url: link };
      const r = await senegal.initiate(req({ currency: 'XOF', phone: '+221770000000' }));
      assert.deepEqual(r, { operatorReference: '9823075', status: 'pending', redirectUrl: link }, mode);
    }
    assert.equal(calls[0]!.body.use_qr, false, 'a link for the phone, not a QR code');
    assert.equal(calls[0]!.body.network, 'ORANGEMONEY');

    authorization = { mode: 'redirect', redirect: 'N/A', redirect_url: link };
    assert.equal((await senegal.initiate(req({ currency: 'XOF' }))).redirectUrl, link, 'the field that holds an address');

    // A prompt on the phone: nothing to open.
    const ivoryCoast = new FlutterwaveConnector({ ...config, operator: 'moov_money', country: 'CI', fetch: fn });
    for (const url of [null, 'N/A', link]) {
      authorization = { mode: 'callback', redirect_url: url };
      assert.deepEqual(await ivoryCoast.initiate(req({ currency: 'XOF' })), { operatorReference: '9823075', status: 'pending' }, String(url));
    }
    authorization = { mode: 'redirect', redirect_url: 'javascript:alert(1)' };
    assert.equal((await ivoryCoast.initiate(req({ currency: 'XOF' }))).redirectUrl, undefined, 'only a web address is given to the customer');
    assert.equal(calls.at(-1)!.body.network, 'MOOV');
    assert.equal('use_qr' in calls.at(-1)!.body, false);
  });

  it('sends the network names of each country', async () => {
    const { fn, calls } = mockFetch({ 'POST /v3/charges': () => pending() });
    const sent: Record<string, string | undefined> = {};
    for (const { country, currency, operators } of CONNECTOR_REGISTRY.find((c) => c.id === 'flutterwave')!.routes)
      for (const operator of operators) {
        await new FlutterwaveConnector({ ...config, operator, country: country!, fetch: fn }).initiate(req({ currency: currency! }));
        sent[`${country} ${operator}`] = calls.at(-1)!.body.network;
      }
    assert.deepEqual(sent, {
      'CM mtn_momo': 'MTN',
      'CM orange_money': 'ORANGEMONEY',
      'CI mtn_momo': 'MTN',
      'CI orange_money': 'ORANGEMONEY',
      'CI moov_money': 'MOOV',
      'SN orange_money': 'ORANGEMONEY',
      'ML orange_money': undefined, // not in Flutterwave's table of networks
      'GH mtn_momo': 'MTN',
      'GH airtel_money': 'TIGO',
      'UG mtn_momo': 'MTN',
      'UG airtel_money': 'AIRTEL',
      'RW mtn_momo': 'MTN',
      'RW airtel_money': 'AIRTEL',
      'ZM mtn_momo': 'MTN',
      'ZM airtel_money': 'AIRTEL',
      'KE mpesa': undefined, // M-Pesa has its own charge type
      'TZ airtel_money': 'AIRTEL',
      'TZ mpesa': 'VODACOM',
    });
  });

  it('uses the M-Pesa charge in Kenya', async () => {
    const { fn, calls } = mockFetch({ 'POST /v3/charges': () => pending() });
    const c = new FlutterwaveConnector({ ...config, operator: 'mpesa', country: 'KE', fetch: fn });
    await c.initiate(req({ currency: 'KES', amount: 10000, phone: '+254700000000' }));
    assert.equal(calls[0]!.url.searchParams.get('type'), 'mpesa');
    assert.equal(calls[0]!.body.amount, '100.00');
  });

  it('refuses an operator or a country the registry does not list', () => {
    assert.throws(() => new FlutterwaveConnector({ ...config, operator: 'wave', country: 'SN' }), /does not carry wave in SN/);
    assert.throws(() => new FlutterwaveConnector({ ...config, operator: 'mtn_momo', country: 'NG' }), /does not carry mtn_momo in NG/);
  });

  it('builds one connector per operator of the country', () => {
    const all = flutterwaveConnectors({ ...config, country: 'CI' });
    assert.deepEqual(
      all.map((c) => c.operator),
      ['mtn_momo', 'orange_money', 'moov_money'],
    );
    assert.deepEqual(
      flutterwaveConnectors({ ...config, country: 'CI', operators: ['orange_money'] }).map((c) => c.operator),
      ['orange_money'],
    );
  });

  it('every registry route has a charge type', () => {
    const fw = CONNECTOR_REGISTRY.find((c) => c.id === 'flutterwave')!;
    for (const r of fw.routes) for (const operator of r.operators) new FlutterwaveConnector({ ...config, operator, country: r.country! });
  });

  it('maps verified statuses, and checks the amount and the currency', async () => {
    let answer: Response = verified({ status: 'pending' });
    const { fn, calls } = mockFetch({ 'GET /v3/transactions/verify_by_reference': () => answer });
    const c = new FlutterwaveConnector({ ...config, operator: 'orange_money', country: 'CM', fetch: fn });
    assert.equal((await c.getStatus(req(), '4193429')).status, 'pending');
    assert.equal(calls[0]!.url.searchParams.get('tx_ref'), 'pay_TEST');

    answer = verified({ status: 'successful', amount: 5000, currency: 'XAF' });
    assert.deepEqual(await c.getStatus(req(), '4193429'), { operatorReference: '4193429', status: 'succeeded' });

    answer = verified({ status: 'successful', amount: 500, currency: 'XAF' });
    const short = await c.getStatus(req(), '4193429');
    assert.equal(short.status, 'failed', 'less than asked is not a payment');
    assert.match(short.failureMessage!, /500 XAF, expected 5000 XAF/);

    answer = verified({ status: 'successful', amount: 5000, currency: 'XOF' });
    assert.equal((await c.getStatus(req(), '4193429')).status, 'failed');

    answer = verified({ status: 'failed', processor_response: 'Insufficient funds in customer wallet' });
    assert.deepEqual(await c.getStatus(req(), '4193429'), {
      operatorReference: '4193429',
      status: 'failed',
      failureCode: 'insufficient_funds',
      failureMessage: 'Insufficient funds in customer wallet',
    });

    answer = verified({ status: 'cancelled' });
    assert.equal((await c.getStatus(req(), '4193429')).failureCode, 'rejected_by_user');

    answer = verified({ status: 'something-new' });
    assert.equal((await c.getStatus(req(), '4193429')).status, 'pending', 'never guess a failure');
  });

  it('normalizes processor responses', () => {
    assert.equal(failureCode('Transaction declined by customer'), 'rejected_by_user');
    assert.equal(failureCode('Request timed out'), 'timeout');
    assert.equal(failureCode('Transaction limit exceeded'), 'limit_exceeded');
    assert.equal(failureCode('Subscriber not registered'), 'invalid_account');
    assert.equal(failureCode('Something odd'), 'operator_error');
    assert.equal(failureCode(undefined), 'operator_error');
  });

  it('keeps a charge pending until Flutterwave knows it, and finds a lost one by our id', async () => {
    let known = false;
    const { fn } = mockFetch({
      'POST /v3/charges': () => {
        throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });
      },
      'GET /v3/transactions/verify_by_reference': () =>
        known ? verified({ status: 'pending' }) : Response.json({ status: 'error', message: 'No transaction was found for this id', data: null }, { status: 400 }),
    });
    const c = new FlutterwaveConnector({ ...config, operator: 'mtn_momo', country: 'CM', fetch: fn });
    await assert.rejects(c.initiate(req()), (e: ConnectorError) => e.retryable && e.maybeReceived);
    assert.equal((c as { idempotentInitiate?: boolean }).idempotentInitiate, undefined, 'Flutterwave does not promise to deduplicate tx_ref');
    assert.equal(await c.findByRequestId(req()), null);
    assert.deepEqual(await c.getStatus(req(), 'pay_TEST'), { operatorReference: 'pay_TEST', status: 'pending' });
    known = true;
    assert.deepEqual(await c.findByRequestId(req()), { operatorReference: '4193429', status: 'pending' });
  });

  it('marks server errors as retryable and refusals as final', async () => {
    let answer: Response = new Response('busy', { status: 503 });
    const { fn } = mockFetch({ 'POST /v3/charges': () => answer });
    const c = new FlutterwaveConnector({ ...config, operator: 'mtn_momo', country: 'CM', fetch: fn });
    await assert.rejects(c.initiate(req()), (e: ConnectorError) => e.retryable && e.maybeReceived);
    answer = new Response('slow down', { status: 429 });
    await assert.rejects(c.initiate(req()), (e: ConnectorError) => e.retryable && !e.maybeReceived);
    answer = Response.json({ status: 'error', message: 'Invalid phone number' }, { status: 400 });
    await assert.rejects(c.initiate(req()), (e: ConnectorError) => !e.retryable && /400/.test(e.message));
    answer = Response.json({ status: 'error', message: 'Merchant not enabled for this method' });
    await assert.rejects(c.initiate(req()), (e: ConnectorError) => !e.retryable && /not enabled/.test(e.message));
  });

  it('refuses payouts and refunds for now', async () => {
    const c = new FlutterwaveConnector({ ...config, operator: 'mtn_momo', country: 'CM', fetch: mockFetch({}).fn });
    assert.equal(c.supportsPayouts, false);
    await assert.rejects(c.initiate(req({ kind: 'payout' })), /payout is not supported/);
  });

  it('runs end to end in the engine: pending, then succeeded', async () => {
    let polls = 0;
    const { fn } = mockFetch({
      'POST /v3/charges': () => pending(7),
      'GET /v3/transactions/verify_by_reference': (_init, url) => {
        polls++;
        const id = url.searchParams.get('tx_ref');
        return polls < 2
          ? Response.json({ status: 'success', data: { id: 7, tx_ref: id, status: 'pending' } })
          : Response.json({ status: 'success', data: { id: 7, tx_ref: id, status: 'successful', amount: 2500, currency: 'XAF' } });
      },
    });
    const engine = new Engine({
      connectors: flutterwaveConnectors({ ...config, country: 'CM', fetch: fn }),
      logger: silentLogger,
      pollIntervalMs: 5,
      maxPollIntervalMs: 10,
    });
    const { transaction } = await engine.execute('payment', { amount: 2500, currency: 'XAF', phone: '+237670000000', operator: 'orange_money' });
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
