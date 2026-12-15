import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import type { Engine } from '../src/core/engine.js';
import { ApiError } from '../src/core/errors.js';
import { fastEngine, final } from './helpers.js';

let engine: Engine;
afterEach(() => engine?.close());

const pay = (phone: string, extra = {}) => engine.create('payment', { amount: 500, currency: 'XAF', phone, ...extra });

describe('engine with the simulator', () => {
  it('collects a payment and detects the Cameroonian operator from the number', async () => {
    ({ engine } = fastEngine());
    const tx = await pay('+237 6 70 00 00 00');
    assert.equal(tx.status, 'pending');
    assert.equal(tx.operator, 'mtn_momo');
    assert.equal(tx.phone, '+237670000000');
    assert.equal(tx.livemode, false);
    assert.match(tx.id, /^pay_/);
    const done = await final(engine, tx);
    assert.equal(done.status, 'succeeded');
    assert.equal((await engine.get(tx.id)).status, 'succeeded');
  });

  it('detects Orange Money Cameroon', async () => {
    ({ engine } = fastEngine());
    assert.equal((await pay('+237690000000')).operator, 'orange_money');
    assert.equal((await pay('+237655000000')).operator, 'orange_money');
    assert.equal((await pay('+237680000000')).operator, 'mtn_momo');
  });

  for (const [suffix, status, code] of [
    ['0001', 'failed', 'insufficient_funds'],
    ['0002', 'failed', 'rejected_by_user'],
    ['0003', 'expired', 'timeout'],
    ['0007', 'failed', 'limit_exceeded'],
  ] as const) {
    it(`scenario ${suffix} ends ${status} (${code})`, async () => {
      ({ engine } = fastEngine());
      const done = await final(engine, await pay(`+23767000${suffix}`));
      assert.equal(done.status, status);
      assert.equal(done.failure_code, code);
    });
  }

  it('fails at once for an invalid account', async () => {
    ({ engine } = fastEngine());
    const tx = await pay('+237670000006');
    assert.equal(tx.status, 'failed');
    assert.equal(tx.failure_code, 'invalid_account');
  });

  it('retries when the operator is flaky', async () => {
    ({ engine } = fastEngine());
    const done = await final(engine, await pay('+237670000004'));
    assert.equal(done.status, 'succeeded');
  });

  it('gives up with operator_error when retries are exhausted', async () => {
    ({ engine } = fastEngine({ initiateRetries: 1 }));
    await assert.rejects(pay('+237670000004'), (e: ApiError) => e.status === 502 && e.type === 'operator_error');
  });

  it('emits the duplicate webhook scenario twice', async () => {
    ({ engine } = fastEngine());
    const tx = await pay('+237670000005');
    const seen: string[] = [];
    engine.onEvent((e) => e.data.id === tx.id && seen.push(e.id));
    await new Promise((r) => setTimeout(r, 600));
    assert.equal(seen.length, 2);
    assert.equal(seen[0], seen[1], 'same event id, so receivers can deduplicate');
  });

  it('waits for a manual decision', async () => {
    const { engine: e, network } = fastEngine();
    engine = e;
    const tx = await pay('+237670000009');
    await new Promise((r) => setTimeout(r, 60));
    assert.equal((await engine.get(tx.id)).status, 'pending');
    assert.ok(network.resolve((await engine.get(tx.id)).operator_reference!, 'succeeded'));
    assert.equal((await engine.refresh(tx.id)).status, 'succeeded');
  });

  it('expires transactions that stay pending too long', async () => {
    ({ engine } = fastEngine({ expireAfterMs: 50 }));
    const done = await final(engine, await pay('+237670000009'));
    assert.equal(done.status, 'expired');
    assert.equal(done.failure_code, 'timeout');
  });

  it('sends payouts', async () => {
    ({ engine } = fastEngine());
    const tx = await engine.create('payout', { amount: 2000, currency: 'KES', phone: '+254700000000', operator: 'mpesa' });
    assert.match(tx.id, /^po_/);
    assert.equal((await final(engine, tx)).status, 'succeeded');
  });

  it('validates input', async () => {
    ({ engine } = fastEngine());
    const bad = async (input: object, param: string) =>
      assert.rejects(engine.create('payment', input as never), (e: ApiError) => e.status === 400 && e.param === param);
    await bad({ amount: 0, currency: 'XAF', phone: '+237670000000' }, 'amount');
    await bad({ amount: 10.5, currency: 'XAF', phone: '+237670000000' }, 'amount');
    await bad({ amount: 10, currency: 'fcfa', phone: '+237670000000' }, 'currency');
    await bad({ amount: 10, currency: 'XAF', phone: '670000000' }, 'phone');
    await bad({ amount: 10, currency: 'XAF', phone: '+221770000000' }, 'operator');
    await bad({ amount: 10, currency: 'XAF', phone: '+237670000000', operator: 'paypal' }, 'operator');
    await bad({ amount: 10, currency: 'XAF', phone: '+237670000000', metadata: { n: 1 } }, 'metadata');
  });

  it('refuses operators without a connector', async () => {
    const { engine: e, network } = fastEngine();
    e.close();
    const { Engine } = await import('../src/core/engine.js');
    engine = new Engine({ connectors: [network.connector('mtn_momo')] });
    await assert.rejects(pay('+237690000000'), (e: ApiError) => e.type === 'operator_not_supported');
  });
});
