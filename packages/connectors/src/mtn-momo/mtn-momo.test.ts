import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MtnMomoConnector, uuidFrom } from './index.js';
import type { ConnectorRequest } from '@nativia/passerelle-core';
import type { ConnectorError } from '@nativia/passerelle-core';

const request: ConnectorRequest = { id: 'pay_TEST', kind: 'payment', amount: 500, currency: 'EUR', phone: '+46733123453', description: 'Order 42', reference: null };

function mockFetch(routes: Record<string, (init: RequestInit) => Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const key = `${init.method} ${new URL(url).pathname}`;
    const route = Object.entries(routes).find(([k]) => key.startsWith(k));
    if (!route) throw new Error(`unexpected ${key}`);
    return route[1](init);
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const token = () => Response.json({ access_token: 'tok', token_type: 'access_token', expires_in: 3600 });

describe('MTN MoMo connector', () => {
  it('requests a payment with a deterministic reference', async () => {
    const { fn, calls } = mockFetch({
      'POST /collection/token/': token,
      'POST /collection/v1_0/requesttopay': () => new Response(null, { status: 202 }),
    });
    const c = new MtnMomoConnector({ subscriptionKey: 'sub', apiUser: 'u', apiKey: 'k', targetEnvironment: 'sandbox', fetch: fn });
    const r = await c.initiate(request);
    assert.equal(r.status, 'pending');
    assert.equal(r.operatorReference, uuidFrom('pay_TEST'));
    const pay = calls[1]!;
    const headers = pay.init.headers as Record<string, string>;
    assert.equal(headers['X-Reference-Id'], r.operatorReference);
    assert.equal(headers['X-Target-Environment'], 'sandbox');
    assert.equal(headers.Authorization, 'Bearer tok');
    const body = JSON.parse(String(pay.init.body));
    assert.equal(body.amount, '5.00', 'EUR has 2 decimals: 500 cents');
    assert.equal(body.payer.partyId, '46733123453');
    assert.equal(c.livemode, false);
    assert.deepEqual(c.currencies, ['EUR']);
  });

  it('removes from the message the characters MTN refuses', async () => {
    const { fn, calls } = mockFetch({
      'POST /collection/token/': token,
      'POST /collection/v1_0/requesttopay': () => new Response(null, { status: 202 }),
    });
    const c = new MtnMomoConnector({ subscriptionKey: 's', apiUser: 'u', apiKey: 'k', targetEnvironment: 'sandbox', fetch: fn });
    const sent = async (description: string | null) => {
      await c.initiate({ ...request, description });
      return JSON.parse(String(calls.at(-1)!.init.body)).payerMessage;
    };
    assert.equal(await sent("L'été : 2 cafe\u0301s (n° 12) & thé, 5 €\n🎉"), 'L été : 2 cafés n 12 thé, 5');
    assert.equal(await sent('Order 42/A_b-c, ɛwe 10:30 a@b.cm'), 'Order 42/A_b-c, ɛwe 10:30 a@b.cm');
    assert.equal(await sent('🎉'), 'Payment');
    assert.equal(await sent(null), 'Payment');
    assert.equal((await sent('a'.repeat(200))).length, 160);
  });

  it('marks a timeout as maybe received and finds the payment by our id', async () => {
    let found = false;
    const { fn } = mockFetch({
      'POST /collection/token/': token,
      'POST /collection/v1_0/requesttopay': () => {
        throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });
      },
      'GET /collection/v1_0/requesttopay/': () => (found ? Response.json({ status: 'PENDING' }) : new Response(null, { status: 404 })),
    });
    const c = new MtnMomoConnector({ subscriptionKey: 's', apiUser: 'u', apiKey: 'k', targetEnvironment: 'sandbox', fetch: fn });
    await assert.rejects(c.initiate(request), (e: ConnectorError) => e.retryable && e.maybeReceived);
    assert.equal(await c.findByRequestId(request), null);
    found = true;
    const r = await c.findByRequestId(request);
    assert.equal(r?.operatorReference, uuidFrom('pay_TEST'));
    assert.equal(r?.status, 'pending');
  });

  it('does not mark a refused connection as maybe received', async () => {
    const { fn } = mockFetch({
      'POST /collection/token/': () => {
        throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
      },
    });
    const c = new MtnMomoConnector({ subscriptionKey: 's', apiUser: 'u', apiKey: 'k', targetEnvironment: 'sandbox', fetch: fn });
    await assert.rejects(c.initiate(request), (e: ConnectorError) => e.retryable && !e.maybeReceived);
  });

  it('maps statuses and reasons', async () => {
    let answer: unknown = {};
    const { fn } = mockFetch({ 'POST /collection/token/': token, 'GET /collection/v1_0/requesttopay/': () => Response.json(answer) });
    const c = new MtnMomoConnector({ subscriptionKey: 's', apiUser: 'u', apiKey: 'k', targetEnvironment: 'mtncameroon', fetch: fn });
    assert.equal(c.livemode, true);
    answer = { status: 'SUCCESSFUL' };
    assert.equal((await c.getStatus(request, 'ref')).status, 'succeeded');
    for (answer of [{ status: 'PENDING' }, { status: 'SOMETHING_NEW' }, {}])
      assert.equal((await c.getStatus(request, 'ref')).status, 'pending');
    answer = { status: 'FAILED', reason: 'NOT_ENOUGH_FUNDS' };
    assert.equal((await c.getStatus(request, 'ref')).failureCode, 'insufficient_funds');
    answer = { status: 'FAILED', reason: { code: 'APPROVAL_REJECTED', message: 'no' } };
    assert.equal((await c.getStatus(request, 'ref')).failureCode, 'rejected_by_user');
    answer = { status: 'FAILED', reason: 'EXPIRED' };
    assert.equal((await c.getStatus(request, 'ref')).status, 'expired');
  });

  it('marks 5xx as retryable and 4xx as final', async () => {
    let code = 503;
    const { fn } = mockFetch({ 'POST /collection/token/': token, 'POST /collection/v1_0/requesttopay': () => new Response('x', { status: code }) });
    const c = new MtnMomoConnector({ subscriptionKey: 's', apiUser: 'u', apiKey: 'k', targetEnvironment: 'sandbox', fetch: fn });
    await assert.rejects(c.initiate(request), (e: ConnectorError) => e.retryable);
    code = 400;
    await assert.rejects(c.initiate(request), (e: ConnectorError) => !e.retryable);
  });
});
