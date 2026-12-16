import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ConnectorError, ConnectorRequest } from '@nativia/passerelle-core';
import { OrangeMoneySenegalConnector } from './index.js';

const MINUTE = 60_000;
const inMs = (ms: number) => new Date(Date.now() + ms).toISOString();
const request: ConnectorRequest = {
  id: 'pay_TEST',
  kind: 'payment',
  amount: 1500,
  currency: 'XOF',
  phone: '+221771234567',
  description: 'Order 42',
  reference: null,
  expiresAt: inMs(5 * MINUTE),
};
const config = { clientId: 'id', clientSecret: 'secret', merchantCode: '123456', merchantName: 'Chez Awa', environment: 'sandbox' as const };

/** Orange's sandbox, with the answers recorded on 2026-12-16. `list` is what the search returns. */
function orange(list: unknown[] = [], qrcode: () => Response = () => Response.json({ qrId: 'dmeDDUq4N445Vgrk23Cp', deepLink: 'https://sugu.orange-sonatel.com/mp/dmeDDUq4N445Vgrk23Cp' })) {
  const calls: { url: URL; init: RequestInit }[] = [];
  const fn = (async (input: string, init: RequestInit) => {
    const url = new URL(input);
    calls.push({ url, init });
    if (url.pathname === '/oauth/v1/token') return Response.json({ access_token: 'tok', token_type: 'bearer', expires_in: 899 });
    if (url.pathname === '/api/eWallet/v4/qrcode') return qrcode();
    if (url.pathname === '/api/eWallet/v1/transactions') return Response.json(list);
    throw new Error(`unexpected ${url}`);
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const attempt = (status: string, more = {}) => ({ transactionId: 'MP261216.1541.A00072', reference: 'pay_TEST', amount: { value: 1500, unit: 'XOF' }, status, createdAt: '2026-12-16T15:41:13Z', ...more });
const statusOf = (list: unknown[], expiresAt?: string) =>
  new OrangeMoneySenegalConnector({ ...config, fetch: orange(list).fn }).getStatus({ ...request, ...(expiresAt ? { expiresAt } : {}) }, 'qr');

describe('Orange Money Senegal connector', () => {
  it('creates a single use link for the customer, which dies when Passerelle stops waiting', async () => {
    const { fn, calls } = orange();
    const c = new OrangeMoneySenegalConnector({ ...config, successUrl: 'https://shop.sn/ok', fetch: fn });
    const r = await c.initiate(request);
    assert.deepEqual(r, { operatorReference: 'dmeDDUq4N445Vgrk23Cp', status: 'pending', redirectUrl: 'https://sugu.orange-sonatel.com/mp/dmeDDUq4N445Vgrk23Cp' });
    assert.equal(calls[0]!.url.origin, 'https://api.sandbox.orange-sonatel.com');
    assert.equal((calls[1]!.init.headers as Record<string, string>).Authorization, 'Bearer tok');
    const { validity, ...body } = JSON.parse(String(calls[1]!.init.body));
    assert.ok(validity > 290 && validity <= 300, String(validity));
    assert.deepEqual(body, {
      code: '123456',
      name: 'Chez Awa',
      amount: { value: 1500, unit: 'XOF' },
      reference: 'pay_TEST',
      restrictions: { isSingleUse: true, payerMsisdn: '771234567' },
      callbackSuccessUrl: 'https://shop.sn/ok',
    });
  });

  it('cuts the merchant name where Orange would answer HTTP 500', async () => {
    const sent = async (merchantName: string) => {
      const { fn, calls } = orange();
      await new OrangeMoneySenegalConnector({ ...config, merchantName, fetch: fn }).initiate(request);
      return JSON.parse(String(calls[1]!.init.body)).name;
    };
    assert.equal(await sent("L'épicerie d'Aïssatou & Cie"), "L'épicerie d'Aïssatou & Ci");
    assert.equal(await sent('a'.repeat(60)), 'a'.repeat(30));
    assert.equal(await sent('&'.repeat(9)), '&'.repeat(6));
    assert.equal(await sent('🎉'.repeat(16)), '🎉'.repeat(15));
  });

  it('refuses a number from another country before calling Orange', async () => {
    const { fn, calls } = orange();
    const c = new OrangeMoneySenegalConnector({ ...config, fetch: fn });
    await assert.rejects(c.initiate({ ...request, phone: '+237690000000' }), (e: ConnectorError) => !e.retryable && /\+221/.test(e.message));
    assert.equal(calls.length, 0);
  });

  it('retries a server error, not a refusal', async () => {
    const fails = (status: number) => new OrangeMoneySenegalConnector({ ...config, fetch: orange([], () => Response.json({ code: '20' }, { status })).fn }).initiate(request);
    await assert.rejects(fails(500), (e: ConnectorError) => e.retryable);
    await assert.rejects(fails(429), (e: ConnectorError) => e.retryable);
    await assert.rejects(fails(400), (e: ConnectorError) => !e.retryable);
  });

  it('succeeds as soon as one attempt is paid, even after a refused one', async () => {
    assert.equal((await statusOf([attempt('SUCCESS')])).status, 'succeeded');
    assert.equal((await statusOf([attempt('FAILED', { createdAt: '2026-12-16T15:42:00Z' }), attempt('SUCCESS')])).status, 'succeeded');
  });

  it('ignores a payment that carries another reference', async () => {
    assert.equal((await statusOf([attempt('SUCCESS', { reference: 'pay_OTHER' })])).status, 'pending');
  });

  it('never calls a smaller payment a success, and says what Orange received', async () => {
    const short = attempt('SUCCESS', { amount: { value: 100, unit: 'XOF' } });
    assert.equal((await statusOf([short])).status, 'pending');
    assert.equal((await statusOf([short, attempt('SUCCESS')])).status, 'succeeded');
    const end = await statusOf([short], inMs(-6 * MINUTE));
    assert.deepEqual([end.status, end.failureCode, end.failureMessage], ['failed', 'operator_error', 'Orange Money reports 100 XOF, expected 1500 XOF']);
  });

  it('stays pending while the link lives: nothing yet, in progress, unknown, or refused once', async () => {
    for (const list of [[], [attempt('INITIATED')], [attempt('SOMETHING_NEW')], [attempt('FAILED')], [attempt('CANCELLED')]])
      assert.equal((await statusOf(list)).status, 'pending', JSON.stringify(list));
  });

  it('waits after the link dies, for a customer still typing their code', async () => {
    assert.equal((await statusOf([], inMs(-4 * MINUTE))).status, 'pending');
    assert.equal((await statusOf([attempt('INITIATED')], inMs(-60 * MINUTE))).status, 'pending');
  });

  it('then gives the last word of Orange', async () => {
    const late = inMs(-6 * MINUTE);
    const empty = await statusOf([], late);
    assert.deepEqual([empty.status, empty.failureCode], ['expired', 'timeout']);
    const cancelled = await statusOf([attempt('CANCELLED')], late);
    assert.deepEqual([cancelled.status, cancelled.failureCode], ['failed', 'rejected_by_user']);
    const failed = await statusOf([attempt('CANCELLED'), attempt('FAILED', { createdAt: '2026-12-16T15:43:00Z', statusReason: 'Balance insufficient' })], late);
    assert.deepEqual([failed.status, failed.failureCode, failed.failureMessage], ['failed', 'operator_error', 'Balance insufficient']);
  });

  it('searches from the day of the payment, and finds nothing when the link was never delivered', async () => {
    const { fn, calls } = orange();
    const c = new OrangeMoneySenegalConnector({ ...config, fetch: fn });
    assert.equal(await c.findByRequestId(request), null);
    const query = calls[1]!.url.searchParams;
    assert.equal(query.get('reference'), 'pay_TEST');
    assert.equal(Date.parse(query.get('fromDateTime')!), Date.parse(request.expiresAt!) - 24 * 60 * MINUTE);
  });
});
