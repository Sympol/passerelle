import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MtnMomoConnector, uuidFrom } from './index.js';
import { Engine, silentLogger, type ConnectorRequest } from '@nativia/passerelle-core';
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
    await assert.rejects(c.initiate(request), (e: ConnectorError) => e.retryable && e.maybeReceived);
    code = 400;
    await assert.rejects(c.initiate(request), (e: ConnectorError) => !e.retryable && !e.maybeReceived);
  });

  it('does not mark a token error as maybe received: the request was never sent', async () => {
    const { fn, calls } = mockFetch({ 'POST /collection/token/': () => new Response('x', { status: 503 }) });
    const c = new MtnMomoConnector({ subscriptionKey: 's', apiUser: 'u', apiKey: 'k', targetEnvironment: 'sandbox', fetch: fn });
    await assert.rejects(c.initiate(request), (e: ConnectorError) => e.retryable && !e.maybeReceived);
    assert.equal(calls.length, 1, 'only the token was asked for');
  });

  it('keeps a payment that got a 502 after it was sent, and finds it by our id', async () => {
    const { fn } = mockFetch({
      'POST /collection/token/': token,
      'POST /collection/v1_0/requesttopay': () => new Response('Bad Gateway', { status: 502 }),
      'GET /collection/v1_0/requesttopay/': () => Response.json({ status: 'SUCCESSFUL', financialTransactionId: '1' }),
    });
    const connector = new MtnMomoConnector({ subscriptionKey: 's', apiUser: 'u', apiKey: 'k', targetEnvironment: 'sandbox', currencies: ['EUR'], fetch: fn });
    const engine = new Engine({ connectors: [connector], logger: silentLogger, initiateRetries: 0, pollIntervalMs: 5, maxPollIntervalMs: 10 });
    const { transaction } = await engine.execute('payment', { amount: 500, currency: 'EUR', phone: '+46733123453', operator: 'mtn_momo' });
    assert.equal(transaction.operator_reference, null, 'kept although the answer was a 502');
    const deadline = Date.now() + 2000;
    let tx = transaction;
    while (tx.status === 'pending' && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 10));
      tx = await engine.get(transaction.id);
    }
    engine.close();
    assert.equal(tx.status, 'succeeded');
    assert.equal(tx.operator_reference, uuidFrom(transaction.id));
  });
});

describe('MTN MoMo connector, payouts (Disbursement)', () => {
  const payout: ConnectorRequest = { ...request, id: 'po_TEST', kind: 'payout', description: "Salaire d'octobre" };
  const disbursement = { subscriptionKey: 'dsub', apiUser: 'du', apiKey: 'dk' };
  const config = { subscriptionKey: 'csub', apiUser: 'cu', apiKey: 'ck', targetEnvironment: 'sandbox', disbursement };

  it('supports payouts only when Disbursement is configured, and refuses one otherwise', async () => {
    const { fn, calls } = mockFetch({});
    const collectOnly = new MtnMomoConnector({ subscriptionKey: 's', apiUser: 'u', apiKey: 'k', targetEnvironment: 'sandbox', fetch: fn });
    assert.equal(collectOnly.supportsPayouts, false);
    await assert.rejects(collectOnly.initiate(payout), (e: ConnectorError) => !e.retryable && /Disbursement is not configured/.test(e.message));
    await assert.rejects(collectOnly.initiate({ ...request, kind: 'refund' }), (e: ConnectorError) => !e.retryable);
    assert.equal(calls.length, 0, 'nothing is sent to MTN');
    assert.equal(new MtnMomoConnector({ ...config, fetch: fn }).supportsPayouts, true);
  });

  it('marks a 5xx answer to a transfer as maybe received', async () => {
    const { fn } = mockFetch({
      'POST /disbursement/token/': () => Response.json({ access_token: 'dtok', token_type: 'access_token', expires_in: 3600 }),
      'POST /disbursement/v1_0/transfer': () => new Response('Gateway Timeout', { status: 504 }),
    });
    const c = new MtnMomoConnector({ ...config, fetch: fn });
    await assert.rejects(c.initiate(payout), (e: ConnectorError) => e.retryable && e.maybeReceived);
  });

  it('sends a transfer with the Disbursement token, key and a deterministic reference', async () => {
    const { fn, calls } = mockFetch({
      'POST /disbursement/token/': () => Response.json({ access_token: 'dtok', token_type: 'access_token', expires_in: 3600 }),
      'POST /disbursement/v1_0/transfer': () => new Response(null, { status: 202 }),
    });
    const c = new MtnMomoConnector({ ...config, fetch: fn });
    const r = await c.initiate(payout);
    assert.deepEqual(r, { operatorReference: uuidFrom('po_TEST'), status: 'pending' });

    const tokenHeaders = calls[0]!.init.headers as Record<string, string>;
    assert.equal(tokenHeaders.Authorization, `Basic ${Buffer.from('du:dk').toString('base64')}`);
    assert.equal(tokenHeaders['Ocp-Apim-Subscription-Key'], 'dsub');

    const transfer = calls[1]!;
    const headers = transfer.init.headers as Record<string, string>;
    assert.equal(headers.Authorization, 'Bearer dtok');
    assert.equal(headers['Ocp-Apim-Subscription-Key'], 'dsub');
    assert.equal(headers['X-Reference-Id'], uuidFrom('po_TEST'));
    assert.equal(headers['X-Target-Environment'], 'sandbox');
    assert.deepEqual(JSON.parse(String(transfer.init.body)), {
      amount: '5.00',
      currency: 'EUR',
      externalId: 'po_TEST',
      payee: { partyIdType: 'MSISDN', partyId: '46733123453' },
      payerMessage: 'po_TEST',
      payeeNote: 'Salaire d octobre',
    });
  });

  it('keeps the collection and disbursement tokens apart', async () => {
    const { fn, calls } = mockFetch({
      'POST /collection/token/': token,
      'POST /disbursement/token/': () => Response.json({ access_token: 'dtok', token_type: 'access_token', expires_in: 3600 }),
      'POST /collection/v1_0/requesttopay': () => new Response(null, { status: 202 }),
      'POST /disbursement/v1_0/transfer': () => new Response(null, { status: 202 }),
    });
    const c = new MtnMomoConnector({ ...config, fetch: fn });
    await c.initiate(request);
    await c.initiate(payout);
    await c.initiate({ ...request, id: 'pay_TWO' });
    await c.initiate({ ...payout, id: 'po_TWO' });
    const paths = calls.map((call) => `${call.init.method} ${new URL(call.url).pathname}`);
    assert.deepEqual(paths, [
      'POST /collection/token/',
      'POST /collection/v1_0/requesttopay',
      'POST /disbursement/token/',
      'POST /disbursement/v1_0/transfer',
      'POST /collection/v1_0/requesttopay',
      'POST /disbursement/v1_0/transfer',
    ]);
    const auth = (i: number) => (calls[i]!.init.headers as Record<string, string>).Authorization;
    assert.equal(auth(1), 'Bearer tok');
    assert.equal(auth(3), 'Bearer dtok');
    assert.equal((calls[1]!.init.headers as Record<string, string>)['Ocp-Apim-Subscription-Key'], 'csub');
  });

  it('treats a 409 as a transfer MTN already has: the same reference cannot pay twice', async () => {
    const { fn } = mockFetch({
      'POST /disbursement/token/': token,
      'POST /disbursement/v1_0/transfer': () => new Response('{"code":"RESOURCE_ALREADY_EXIST"}', { status: 409 }),
    });
    const r = await new MtnMomoConnector({ ...config, fetch: fn }).initiate(payout);
    assert.deepEqual(r, { operatorReference: uuidFrom('po_TEST'), status: 'pending' });
  });

  it('reads the status of a transfer, and says whose balance is too low', async () => {
    let answer: unknown = {};
    const { fn, calls } = mockFetch({ 'POST /disbursement/token/': token, 'GET /disbursement/v1_0/transfer/': () => Response.json(answer) });
    const c = new MtnMomoConnector({ ...config, fetch: fn });
    answer = { status: 'SUCCESSFUL' };
    assert.equal((await c.getStatus(payout, 'ref')).status, 'succeeded');
    assert.equal(new URL(calls.at(-1)!.url).pathname, '/disbursement/v1_0/transfer/ref');
    answer = { status: 'PENDING' };
    assert.equal((await c.getStatus(payout, 'ref')).status, 'pending');
    answer = { status: 'FAILED', reason: 'NOT_ENOUGH_FUNDS' };
    assert.deepEqual(await c.getStatus(payout, 'ref'), {
      operatorReference: 'ref',
      status: 'failed',
      failureCode: 'insufficient_funds',
      failureMessage: 'Your MTN disbursement balance is too low',
    });
    answer = { status: 'FAILED', reason: 'PAYEE_NOT_FOUND' };
    assert.equal((await c.getStatus(payout, 'ref')).failureCode, 'invalid_account');
  });

  it('keeps the customer side message for a payment that lacks funds', async () => {
    const { fn } = mockFetch({ 'POST /collection/token/': token, 'GET /collection/v1_0/requesttopay/': () => Response.json({ status: 'FAILED', reason: 'NOT_ENOUGH_FUNDS' }) });
    const r = await new MtnMomoConnector({ ...config, fetch: fn }).getStatus(request, 'ref');
    assert.equal(r.failureCode, 'insufficient_funds');
    assert.equal(r.failureMessage, 'NOT_ENOUGH_FUNDS');
  });

  it('finds a transfer whose answer was lost by our id', async () => {
    let found = false;
    const { fn, calls } = mockFetch({
      'POST /disbursement/token/': token,
      'GET /disbursement/v1_0/transfer/': () => (found ? Response.json({ status: 'SUCCESSFUL' }) : new Response(null, { status: 404 })),
    });
    const c = new MtnMomoConnector({ ...config, fetch: fn });
    assert.equal(await c.findByRequestId(payout), null);
    found = true;
    assert.deepEqual(await c.findByRequestId(payout), { operatorReference: uuidFrom('po_TEST'), status: 'succeeded' });
    assert.equal(new URL(calls.at(-1)!.url).pathname, `/disbursement/v1_0/transfer/${uuidFrom('po_TEST')}`);
  });

  it('writes "Payout" when the description leaves nothing to show', async () => {
    const { fn, calls } = mockFetch({ 'POST /disbursement/token/': token, 'POST /disbursement/v1_0/transfer': () => new Response(null, { status: 202 }) });
    await new MtnMomoConnector({ ...config, fetch: fn }).initiate({ ...payout, description: null });
    assert.equal(JSON.parse(String(calls.at(-1)!.init.body)).payeeNote, 'Payout');
  });
});

describe('MTN MoMo connector, refunds (Disbursement)', () => {
  const paymentReference = uuidFrom('pay_TEST');
  const refund: ConnectorRequest = { ...request, id: 're_TEST', kind: 'refund', description: "Commande annulée, désolé", paymentOperatorReference: paymentReference };
  const disbursement = { subscriptionKey: 'dsub', apiUser: 'du', apiKey: 'dk' };
  const config = { subscriptionKey: 'csub', apiUser: 'cu', apiKey: 'ck', targetEnvironment: 'sandbox', disbursement };
  const dtoken = () => Response.json({ access_token: 'dtok', token_type: 'access_token', expires_in: 3600 });

  it('supports refunds only when Disbursement is configured, and refuses one otherwise', async () => {
    const { fn, calls } = mockFetch({});
    const collectOnly = new MtnMomoConnector({ subscriptionKey: 's', apiUser: 'u', apiKey: 'k', targetEnvironment: 'sandbox', fetch: fn });
    assert.equal(collectOnly.supportsRefunds, false);
    await assert.rejects(collectOnly.initiate(refund), (e: ConnectorError) => !e.retryable && /refunds need its own subscription key/.test(e.message));
    assert.equal(calls.length, 0, 'nothing is sent to MTN');
    assert.equal(new MtnMomoConnector({ ...config, fetch: fn }).supportsRefunds, true);
  });

  it('refuses a refund without the payment reference, before calling MTN', async () => {
    const { fn, calls } = mockFetch({});
    const c = new MtnMomoConnector({ ...config, fetch: fn });
    for (const paymentOperatorReference of [undefined, ''])
      await assert.rejects(c.initiate({ ...refund, paymentOperatorReference }), (e: ConnectorError) => !e.retryable && /reference of the payment/.test(e.message));
    assert.equal(calls.length, 0);
  });

  it('sends a refund with the Disbursement token, a deterministic reference and the payment to refund', async () => {
    const { fn, calls } = mockFetch({ 'POST /disbursement/token/': dtoken, 'POST /disbursement/v1_0/refund': () => new Response(null, { status: 202 }) });
    const c = new MtnMomoConnector({ ...config, fetch: fn });
    const r = await c.initiate({ ...refund, amount: 250 });
    assert.deepEqual(r, { operatorReference: uuidFrom('re_TEST'), status: 'pending' });

    const sent = calls[1]!;
    const headers = sent.init.headers as Record<string, string>;
    assert.equal(headers.Authorization, 'Bearer dtok');
    assert.equal(headers['Ocp-Apim-Subscription-Key'], 'dsub');
    assert.equal(headers['X-Reference-Id'], uuidFrom('re_TEST'));
    assert.deepEqual(JSON.parse(String(sent.init.body)), {
      amount: '2.50',
      currency: 'EUR',
      externalId: 're_TEST',
      payerMessage: 're_TEST',
      payeeNote: 'Commande annulée, désolé',
      referenceIdToRefund: paymentReference,
    });
  });

  it('writes "Refund" when the reason leaves nothing to show', async () => {
    const { fn, calls } = mockFetch({ 'POST /disbursement/token/': dtoken, 'POST /disbursement/v1_0/refund': () => new Response(null, { status: 202 }) });
    await new MtnMomoConnector({ ...config, fetch: fn }).initiate({ ...refund, description: null });
    assert.equal(JSON.parse(String(calls.at(-1)!.init.body)).payeeNote, 'Refund');
  });

  it('reads an unexpected answer without a body (204) as a connector error, not a TypeError', async () => {
    const { fn } = mockFetch({ 'POST /collection/token/': token, 'POST /disbursement/token/': dtoken,
      'POST /collection/v1_0/requesttopay': () => new Response(null, { status: 204 }), 'POST /disbursement/v1_0/refund': () => new Response(null, { status: 204 }) });
    const c = new MtnMomoConnector({ ...config, fetch: fn });
    for (const r of [request, refund]) await assert.rejects(c.initiate(r), (e: Error) => e.name !== 'TypeError' && 'retryable' in e);
  });

  it('treats a 409 as a refund MTN already has, and a 5xx as maybe received', async () => {
    let code = 409;
    const { fn } = mockFetch({ 'POST /disbursement/token/': dtoken, 'POST /disbursement/v1_0/refund': () => new Response('x', { status: code }) });
    const c = new MtnMomoConnector({ ...config, fetch: fn });
    assert.deepEqual(await c.initiate(refund), { operatorReference: uuidFrom('re_TEST'), status: 'pending' });
    code = 504;
    await assert.rejects(c.initiate(refund), (e: ConnectorError) => e.retryable && e.maybeReceived);
    code = 400;
    await assert.rejects(c.initiate(refund), (e: ConnectorError) => !e.retryable);
  });

  it('fails at once when MTN does not know the payment to refund, and gives the amount back', async () => {
    const notFound = () => Response.json({ message: 'The transaction could not be found', code: 'TRANSACTION_NOT_FOUND' }, { status: 500 });
    const { fn, calls } = mockFetch({ 'POST /disbursement/token/': dtoken, 'POST /disbursement/v1_0/refund': notFound });
    const c = new MtnMomoConnector({ ...config, fetch: fn });
    await assert.rejects(c.initiate(refund), (e: ConnectorError) => !e.retryable && !e.maybeReceived && /TRANSACTION_NOT_FOUND/.test(e.message));

    const { fn: engineFetch } = mockFetch({
      'POST /collection/token/': token,
      'POST /disbursement/token/': dtoken,
      'POST /collection/v1_0/requesttopay': () => new Response(null, { status: 202 }),
      'GET /collection/v1_0/requesttopay/': () => Response.json({ status: 'SUCCESSFUL' }),
      'POST /disbursement/v1_0/refund': () => {
        calls.push({ url: 'refund', init: {} });
        return notFound();
      },
    });
    const connector = new MtnMomoConnector({ ...config, currencies: ['EUR'], fetch: engineFetch });
    const engine = new Engine({ connectors: [connector], logger: silentLogger, pollIntervalMs: 5, maxPollIntervalMs: 10, initiateRetryDelayMs: 1 });
    try {
      const { transaction: payment } = await engine.execute('payment', { amount: 1000, currency: 'EUR', phone: '+46733123400', operator: 'mtn_momo' });
      const deadline = Date.now() + 2000;
      while ((await engine.get(payment.id)).status === 'pending' && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10));
      const before = calls.length;
      await assert.rejects(engine.refund(payment.id), /TRANSACTION_NOT_FOUND/);
      assert.equal(calls.length - before, 1, 'asked once, not retried');
      assert.equal((await engine.get(payment.id)).amount_refunded, 0, 'the reserved amount is given back');
    } finally {
      engine.close();
    }
  });

  it('reads the status of a refund, and says whose balance is too low', async () => {
    let answer: unknown = {};
    const { fn, calls } = mockFetch({ 'POST /disbursement/token/': dtoken, 'GET /disbursement/v1_0/refund/': () => Response.json(answer) });
    const c = new MtnMomoConnector({ ...config, fetch: fn });
    answer = { status: 'SUCCESSFUL' };
    assert.equal((await c.getStatus(refund, 'ref')).status, 'succeeded');
    assert.equal(new URL(calls.at(-1)!.url).pathname, '/disbursement/v1_0/refund/ref');
    answer = { status: 'PENDING' };
    assert.equal((await c.getStatus(refund, 'ref')).status, 'pending');
    answer = { status: 'FAILED', reason: 'NOT_ENOUGH_FUNDS' };
    assert.equal((await c.getStatus(refund, 'ref')).failureMessage, 'Your MTN disbursement balance is too low');
  });

  it('finds a refund whose answer was lost by our id', async () => {
    let found = false;
    const { fn, calls } = mockFetch({
      'POST /disbursement/token/': dtoken,
      'GET /disbursement/v1_0/refund/': () => (found ? Response.json({ status: 'SUCCESSFUL' }) : new Response(null, { status: 404 })),
    });
    const c = new MtnMomoConnector({ ...config, fetch: fn });
    assert.equal(await c.findByRequestId(refund), null);
    found = true;
    assert.deepEqual(await c.findByRequestId(refund), { operatorReference: uuidFrom('re_TEST'), status: 'succeeded' });
    assert.equal(new URL(calls.at(-1)!.url).pathname, `/disbursement/v1_0/refund/${uuidFrom('re_TEST')}`);
  });

  it('refunds a payment end to end through the engine, and gives the amount back when MTN refuses', async () => {
    let refundStatus = 'SUCCESSFUL';
    const { fn, calls } = mockFetch({
      'POST /collection/token/': token,
      'POST /disbursement/token/': dtoken,
      'POST /collection/v1_0/requesttopay': () => new Response(null, { status: 202 }),
      'GET /collection/v1_0/requesttopay/': () => Response.json({ status: 'SUCCESSFUL' }),
      'POST /disbursement/v1_0/refund': () => new Response(null, { status: 202 }),
      'GET /disbursement/v1_0/refund/': () => Response.json(refundStatus === 'SUCCESSFUL' ? { status: 'SUCCESSFUL' } : { status: 'FAILED', reason: 'NOT_ENOUGH_FUNDS' }),
    });
    const connector = new MtnMomoConnector({ ...config, currencies: ['EUR'], fetch: fn });
    const engine = new Engine({ connectors: [connector], logger: silentLogger, pollIntervalMs: 5, maxPollIntervalMs: 10 });
    const settle = async (id: string) => {
      const deadline = Date.now() + 2000;
      let tx = await engine.get(id);
      while (tx.status === 'pending' && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 10));
        tx = await engine.get(id);
      }
      return tx;
    };
    try {
      const { transaction: payment } = await engine.execute('payment', { amount: 1000, currency: 'EUR', phone: '+46733123454', operator: 'mtn_momo' });
      assert.equal((await settle(payment.id)).status, 'succeeded');

      const { transaction: first } = await engine.refund(payment.id, { amount: 400, reason: 'Article manquant' });
      assert.equal((await settle(first.id)).status, 'succeeded');
      const sent = calls.find((c) => c.init.method === 'POST' && c.url.endsWith('/disbursement/v1_0/refund'))!;
      assert.equal(JSON.parse(String(sent.init.body)).referenceIdToRefund, uuidFrom(payment.id), 'MTN is told which payment to refund');
      assert.equal((await engine.get(payment.id)).amount_refunded, 400);

      refundStatus = 'FAILED';
      const { transaction: second } = await engine.refund(payment.id);
      assert.equal(second.amount, 600, 'the rest of the payment');
      const failed = await settle(second.id);
      assert.equal(failed.status, 'failed');
      assert.equal(failed.failure_code, 'insufficient_funds');
      assert.equal((await engine.get(payment.id)).amount_refunded, 400, 'a failed refund gives its amount back');
    } finally {
      engine.close();
    }
  });
});
