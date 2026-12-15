import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import type { ApiError, Engine, PasserelleEvent } from '@nativia/passerelle-core';
import { MemoryStore } from '@nativia/passerelle-core';
import { SqliteStore } from '@nativia/passerelle-core/sqlite';
import { fastEngine, final } from './testing.js';

let engine: Engine;
afterEach(() => engine?.close());

async function paid(phone = '+237670000000', amount = 15000) {
  const tx = await engine.create('payment', { amount, currency: 'XAF', phone, reference: 'CMD-1042' });
  const done = await final(engine, tx);
  assert.equal(done.status, 'succeeded');
  return done;
}

const rejects = async (p: Promise<unknown>, code: string, match: RegExp) =>
  assert.rejects(p, (e: ApiError) => e.type === code && match.test(e.message));

for (const [name, store] of [
  ['memory', () => new MemoryStore()],
  ['sqlite', () => new SqliteStore(':memory:')],
] as const) {
  describe(`refunds (${name} store)`, () => {
    it('refunds a payment in full and emits refund.succeeded', async () => {
      ({ engine } = fastEngine({ store: store() }));
      const payment = await paid();
      const events: PasserelleEvent[] = [];
      engine.onEvent((e) => events.push(e));
      const { transaction: refund } = await engine.refund(payment.id, { reason: 'Article returned' });
      assert.match(refund.id, /^re_/);
      assert.equal(refund.object, 'refund');
      assert.equal(refund.payment_id, payment.id);
      assert.equal(refund.amount, 15000);
      assert.equal(refund.phone, payment.phone);
      assert.equal(refund.description, 'Article returned');
      assert.equal((await engine.get(payment.id)).amount_refunded, 15000);
      const done = await final(engine, refund);
      assert.equal(done.status, 'succeeded');
      assert.deepEqual(
        events.map((e) => e.type),
        ['refund.succeeded'],
      );
      await rejects(engine.refund(payment.id), 'invalid_request', /already fully refunded/);
    });

    it('refunds in parts, never more than was paid, even concurrently', async () => {
      ({ engine } = fastEngine({ store: store() }));
      const payment = await paid();
      await engine.refund(payment.id, { amount: 5000 });
      const results = await Promise.allSettled([
        engine.refund(payment.id, { amount: 6000 }),
        engine.refund(payment.id, { amount: 6000 }),
      ]);
      assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
      assert.equal((await engine.get(payment.id)).amount_refunded, 11000);
      const { transaction: rest } = await engine.refund(payment.id);
      assert.equal(rest.amount, 4000);
      assert.equal((await engine.listRefunds(payment.id)).length, 3);
    });

    it('gives the amount back to the payment when a refund fails', async () => {
      // Payments from …0009 wait for a manual decision, and so do their refunds.
      const { engine: e, network } = fastEngine({ store: store() });
      engine = e;
      const tx = await engine.create('payment', { amount: 2000, currency: 'XAF', phone: '+237670000009' });
      network.resolve(tx.operator_reference!, 'succeeded');
      await final(engine, tx);
      const { transaction: refund } = await engine.refund(tx.id);
      assert.equal((await engine.get(tx.id)).amount_refunded, 2000);
      network.resolve(refund.operator_reference!, 'failed');
      assert.equal((await final(engine, refund)).status, 'failed');
      assert.equal((await engine.get(tx.id)).amount_refunded, 0);
    });

    it('refuses what cannot be refunded', async () => {
      ({ engine } = fastEngine({ store: store() }));
      const pending = await engine.create('payment', { amount: 500, currency: 'XAF', phone: '+237670000009' });
      await rejects(engine.refund(pending.id), 'invalid_request', /Only a succeeded payment/);
      await rejects(engine.refund('pay_missing'), 'not_found', /pay_missing/);
      const payment = await paid();
      await rejects(engine.refund(payment.id, { amount: 0 }), 'invalid_request', /positive integer/);
      await rejects(engine.refund(payment.id, { amount: 20000 }), 'invalid_request', /more than what is left/);
      const { transaction: refund } = await engine.refund(payment.id, { amount: 100 });
      await rejects(engine.refund(refund.id), 'not_found', /No payment/);
    });

    it('replays a refund with the same Idempotency-Key', async () => {
      ({ engine } = fastEngine({ store: store() }));
      const payment = await paid();
      const a = await engine.refund(payment.id, { amount: 1000 }, { idempotencyKey: 'refund-1' });
      const b = await engine.refund(payment.id, { amount: 1000 }, { idempotencyKey: 'refund-1' });
      assert.equal(b.replayed, true);
      assert.equal(b.transaction.id, a.transaction.id);
      assert.equal((await engine.get(payment.id)).amount_refunded, 1000);
    });
  });
}
