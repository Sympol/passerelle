import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { unexpected } from './http.js';
import { MpesaConnector } from './mpesa/index.js';
import { MtnMomoConnector } from './mtn-momo/index.js';
import { OrangeMoneyConnector } from './orange-money/index.js';
import { OrangeMoneySenegalConnector } from './orange-money-senegal/index.js';
import { WaveConnector } from './wave/index.js';
import type { Connector, ConnectorError, ConnectorRequest } from '@nativia/passerelle-core';

type Handler = (init: RequestInit, url: URL) => Response;

function mockFetch(routes: Record<string, Handler>) {
  const calls: { url: URL; init: RequestInit; body: any }[] = [];
  const fn = (async (raw: string, init: RequestInit) => {
    const url = new URL(raw);
    const body = typeof init.body === 'string' && init.body.startsWith('{') ? JSON.parse(init.body) : init.body;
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
  amount: 1000,
  currency: 'XOF',
  phone: '+221770000000',
  description: 'Order 42',
  reference: 'order-42',
  ...over,
});

describe('Orange Money connector', () => {
  const token = () => Response.json({ token_type: 'Bearer', access_token: 'otok', expires_in: '7776000' });
  const config = { authorization: 'abc', merchantKey: 'mk', returnUrl: 'https://shop/ok', cancelUrl: 'https://shop/ko', notifUrl: 'https://shop/n' };

  it('creates a web payment and returns the payment page', async () => {
    const { fn, calls } = mockFetch({
      'POST /oauth/v3/token': token,
      'POST /orange-money-webpay/cm/v1/webpayment': () =>
        Response.json({ status: 201, message: 'OK', pay_token: 'pt_1', payment_url: 'https://webpayment.orange/pt_1', notif_token: 'n' }, { status: 201 }),
    });
    const c = new OrangeMoneyConnector({ ...config, country: 'cm', fetch: fn });
    assert.deepEqual(c.currencies, ['XAF']);
    assert.equal(c.livemode, true);
    const r = await c.initiate(req({ currency: 'XAF' }));
    assert.equal(r.operatorReference, 'pt_1');
    assert.equal(r.redirectUrl, 'https://webpayment.orange/pt_1');
    assert.equal((calls[0]!.init.headers as Record<string, string>).Authorization, 'Basic abc');
    const pay = calls[1]!;
    assert.equal((pay.init.headers as Record<string, string>).Authorization, 'Bearer otok');
    assert.equal(pay.body.merchant_key, 'mk');
    assert.equal(pay.body.order_id, 'pay_TEST');
    assert.equal(pay.body.currency, 'XAF');
  });

  it('uses the OUV test currency in the sandbox and maps statuses', async () => {
    let status = 'PENDING';
    const { fn, calls } = mockFetch({
      'POST /oauth/v3/token': token,
      'POST /orange-money-webpay/dev/v1/webpayment': () => Response.json({ pay_token: 'pt', payment_url: 'u' }, { status: 201 }),
      'POST /orange-money-webpay/dev/v1/transactionstatus': () => Response.json({ status, order_id: 'pay_TEST' }),
    });
    const c = new OrangeMoneyConnector({ ...config, country: 'dev', fetch: fn });
    await c.initiate(req());
    assert.equal(calls[1]!.body.currency, 'OUV');
    assert.equal((await c.getStatus(req(), 'pt')).status, 'pending');
    assert.equal(calls.at(-1)!.body.pay_token, 'pt');
    status = 'SUCCESS';
    assert.equal((await c.getStatus(req(), 'pt')).status, 'succeeded');
    status = 'FAILED';
    assert.equal((await c.getStatus(req(), 'pt')).failureCode, 'rejected_by_user');
    status = 'EXPIRED';
    assert.equal((await c.getStatus(req(), 'pt')).status, 'expired');
    assert.equal(calls.filter((x) => x.url.pathname.endsWith('/token')).length, 1, 'token is cached');
  });
});

describe('Wave connector', () => {
  it('creates a checkout session restricted to the payer', async () => {
    const { fn, calls } = mockFetch({
      'POST /v1/checkout/sessions': () =>
        Response.json({ id: 'cos-1', wave_launch_url: 'https://pay.wave.com/c/cos-1', checkout_status: 'open', payment_status: 'processing' }),
    });
    const c = new WaveConnector({ apiKey: 'wave_sn_prod_x', successUrl: 'https://shop/ok', errorUrl: 'https://shop/ko', fetch: fn });
    const r = await c.initiate(req());
    assert.equal(r.operatorReference, 'cos-1');
    assert.equal(r.redirectUrl, 'https://pay.wave.com/c/cos-1');
    const headers = calls[0]!.init.headers as Record<string, string>;
    assert.equal(headers.Authorization, 'Bearer wave_sn_prod_x');
    assert.equal(headers['Idempotency-Key'], 'pay_TEST');
    assert.deepEqual(calls[0]!.body, {
      amount: '1000',
      currency: 'XOF',
      client_reference: 'pay_TEST',
      success_url: 'https://shop/ok',
      error_url: 'https://shop/ko',
      restrict_payer_mobile: '+221770000000',
    });
  });

  it('maps checkout and payment statuses', async () => {
    let session: object = {};
    const { fn } = mockFetch({ 'GET /v1/checkout/sessions/': () => Response.json(session) });
    const c = new WaveConnector({ apiKey: 'k', successUrl: 's', errorUrl: 'e', fetch: fn });
    session = { checkout_status: 'open', payment_status: 'processing' };
    assert.equal((await c.getStatus(req(), 'cos-1')).status, 'pending');
    session = { checkout_status: 'complete', payment_status: 'succeeded' };
    assert.equal((await c.getStatus(req(), 'cos-1')).status, 'succeeded');
    session = { checkout_status: 'open', payment_status: 'cancelled', last_payment_error: { code: 'insufficient-funds', message: 'x' } };
    assert.equal((await c.getStatus(req(), 'cos-1')).failureCode, 'insufficient_funds');
    session = { checkout_status: 'expired', payment_status: 'processing' };
    assert.equal((await c.getStatus(req(), 'cos-1')).status, 'expired');
  });

  it('marks server errors as retryable, not maybe received: without the link, the customer cannot pay', async () => {
    const { fn } = mockFetch({ 'POST /v1/checkout/sessions': () => new Response('down', { status: 503 }) });
    const c = new WaveConnector({ apiKey: 'k', successUrl: 's', errorUrl: 'e', fetch: fn });
    await assert.rejects(c.initiate(req()), (e: ConnectorError) => e.retryable && !e.maybeReceived);
  });
});

describe('an unreadable answer when no money can have moved', () => {
  const mpesa = { consumerKey: 'ck', consumerSecret: 'cs', shortCode: '174379', passkey: 'pk', callbackUrl: 'https://shop/cb' };
  const orange = { authorization: 'Basic x', country: 'dev', merchantKey: 'm', returnUrl: 'r', cancelUrl: 'c', notifUrl: 'n' };
  const senegal = { clientId: 'i', clientSecret: 's', merchantCode: '123456', merchantName: 'Shop', environment: 'sandbox' as const };
  const mtn = { subscriptionKey: 'k', apiUser: 'u', apiKey: 'a', targetEnvironment: 'sandbox' };
  const wave = { apiKey: 'k', successUrl: 's', errorUrl: 'e' };
  const kes = { currency: 'KES', phone: '+254708374149' } as const;
  const connectors: Record<string, { make: (http: typeof fetch) => Connector; request?: Partial<ConnectorRequest>; hasToken: boolean; link: boolean }> = {
    'M-Pesa': { make: (http) => new MpesaConnector({ ...mpesa, fetch: http }), request: kes, hasToken: true, link: false },
    'MTN MoMo': { make: (http) => new MtnMomoConnector({ ...mtn, fetch: http }), request: { currency: 'EUR' }, hasToken: true, link: false },
    'Orange Money': { make: (http) => new OrangeMoneyConnector({ ...orange, fetch: http }), hasToken: true, link: true },
    'Orange Money Senegal': { make: (http) => new OrangeMoneySenegalConnector({ ...senegal, fetch: http }), hasToken: true, link: true },
    Wave: { make: (http) => new WaveConnector({ ...wave, fetch: http }), hasToken: false, link: true },
  };
  const cut = () => new Response('{"access_tok');
  const isToken = (url: string) => /token|oauth/.test(url);

  for (const [name, { make, request, hasToken, link }] of Object.entries(connectors)) {
    if (hasToken)
      it(`${name}: a token that cannot be read or never comes is not a lost payment`, async () => {
        const timeout = () => {
          throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
        };
        for (const answer of [cut, () => new Response('<html>'), timeout]) {
          const asked: string[] = [];
          const c = make((async (url: string) => {
            asked.push(url);
            return answer();
          }) as unknown as typeof fetch);
          await assert.rejects(c.initiate(req(request)), { name: 'ConnectorError', maybeReceived: false, retryable: true });
          assert.equal(asked.length, 1);
          assert.ok(isToken(asked[0]!), 'only the token was asked');
        }
      });
    if (link)
      it(`${name}: without its link, the customer cannot pay`, async () => {
        for (const body of ['{"pay', '<html>', '', 'null', '{}']) {
          const c = make((async (url: string) =>
            isToken(url) ? Response.json({ access_token: 't', expires_in: 3600 }) : new Response(body, { status: 201 })) as unknown as typeof fetch);
          await assert.rejects(c.initiate(req(request)), { name: 'ConnectorError', maybeReceived: false, retryable: false }, body);
        }
      });
  }
});

describe('unexpected HTTP answers', () => {
  it('marks a 5xx answer to a request that moves money as maybe received, and nothing else', async () => {
    for (const status of [500, 502, 503, 504]) {
      const e = await unexpected('Op', new Response('x', { status }), 'charge', { movesMoney: true });
      assert.ok(e.retryable && e.maybeReceived, `${status} after a charge`);
      assert.ok(!(await unexpected('Op', new Response('x', { status }), 'token')).maybeReceived, `${status} on a token`);
    }
    for (const status of [400, 401, 409, 429]) {
      const e = await unexpected('Op', new Response('x', { status }), 'charge', { movesMoney: true });
      assert.ok(!e.maybeReceived, `${status} is an answer: the request was not processed`);
    }
  });
});

describe('M-Pesa connector', () => {
  const token = () => Response.json({ access_token: 'mtok', expires_in: '3599' });
  const config = { consumerKey: 'ck', consumerSecret: 'cs', shortCode: '174379', passkey: 'pk', callbackUrl: 'https://shop/cb' };

  it('sends an STK push with the Daraja password', async () => {
    const { fn, calls } = mockFetch({
      'GET /oauth/v1/generate': token,
      'POST /mpesa/stkpush/v1/processrequest': () =>
        Response.json({ MerchantRequestID: 'm', CheckoutRequestID: 'ws_CO_1', ResponseCode: '0', ResponseDescription: 'Success' }),
    });
    const c = new MpesaConnector({ ...config, fetch: fn });
    assert.equal(c.livemode, false);
    const r = await c.initiate(req({ currency: 'KES', phone: '+254708374149', amount: 1000 }));
    assert.equal(r.operatorReference, 'ws_CO_1');
    assert.equal(calls[0]!.url.searchParams.get('grant_type'), 'client_credentials');
    const b = calls[1]!.body;
    assert.equal(b.PhoneNumber, '254708374149');
    assert.equal(b.PartyB, '174379');
    assert.equal(b.Amount, 10);
    assert.equal(b.AccountReference, 'order-42');
    assert.match(b.Timestamp, /^\d{14}$/);
    assert.equal(Buffer.from(b.Password, 'base64').toString(), `174379pk${b.Timestamp}`);
  });

  it('an accepted push whose answer cannot be read may have reached the customer; a refusal has not', async () => {
    const answers = [
      { res: () => new Response('{"ResponseCode":"0","Check'), maybeReceived: true },
      { res: () => new Response('<html>'), maybeReceived: true },
      { res: () => Response.json({ ResponseCode: '1', errorMessage: 'no' }), maybeReceived: false },
      { res: () => Response.json({ errorCode: '400.002.02', errorMessage: 'Bad Request' }, { status: 400 }), maybeReceived: false },
      { res: () => Response.json({ errorCode: '500.001.1001', errorMessage: 'Unable to lock subscriber' }, { status: 500 }), maybeReceived: false },
    ];
    for (const { res, maybeReceived } of answers) {
      const { fn } = mockFetch({ 'GET /oauth/v1/generate': token, 'POST /mpesa/stkpush/v1/processrequest': res });
      const c = new MpesaConnector({ ...config, fetch: fn });
      await assert.rejects(c.initiate(req({ currency: 'KES', phone: '+254708374149', amount: 1000 })), { name: 'ConnectorError', maybeReceived });
    }
  });

  it('refuses fractions of a shilling', async () => {
    const { fn } = mockFetch({ 'GET /oauth/v1/generate': token });
    const c = new MpesaConnector({ ...config, fetch: fn });
    await assert.rejects(c.initiate(req({ currency: 'KES', phone: '+254708374149', amount: 1050 })), /whole shillings/);
  });

  it('uses Kenyan time in the password timestamp', () => {
    const c = new MpesaConnector(config);
    assert.equal(c.password(new Date('2026-12-15T21:30:05Z')).timestamp, '20261216003005');
  });

  it('maps query results, including the "still processing" answer', async () => {
    let answer: { status: number; body: object } = { status: 200, body: {} };
    const { fn } = mockFetch({
      'GET /oauth/v1/generate': token,
      'POST /mpesa/stkpushquery/v1/query': () => Response.json(answer.body, { status: answer.status }),
    });
    const c = new MpesaConnector({ ...config, fetch: fn });
    answer = { status: 500, body: { errorCode: '500.001.1001', errorMessage: 'The transaction is being processed' } };
    assert.equal((await c.getStatus(req(), 'ws')).status, 'pending');
    answer = { status: 200, body: { ResponseCode: '0', ResultCode: '0', ResultDesc: 'ok' } };
    assert.equal((await c.getStatus(req(), 'ws')).status, 'succeeded');
    answer = { status: 200, body: { ResultCode: '1032', ResultDesc: 'Request cancelled by user' } };
    assert.equal((await c.getStatus(req(), 'ws')).failureCode, 'rejected_by_user');
    answer = { status: 200, body: { ResultCode: '1', ResultDesc: 'The balance is insufficient' } };
    assert.equal((await c.getStatus(req(), 'ws')).failureCode, 'insufficient_funds');
    answer = { status: 200, body: { ResultCode: '1037', ResultDesc: 'DS timeout' } };
    assert.equal((await c.getStatus(req(), 'ws')).status, 'expired');
    answer = { status: 200, body: { ResultCode: 17, ResultDesc: 'Rule limited.' } };
    assert.equal((await c.getStatus(req(), 'ws')).failureCode, 'limit_exceeded');
    // Seen in the sandbox while the prompt was still open on the phone (issue #6).
    answer = { status: 200, body: { ResultCode: '4999', ResultDesc: 'The transaction is still under processing' } };
    assert.equal((await c.getStatus(req(), 'ws')).status, 'pending');
    // Never guess a failure (ADR 0014): the engine logs it and asks again.
    answer = { status: 200, body: { ResultCode: '7777', ResultDesc: 'Something new' } };
    await assert.rejects(c.getStatus(req(), 'ws'), /unknown ResultCode 7777: Something new/);
  });
});
