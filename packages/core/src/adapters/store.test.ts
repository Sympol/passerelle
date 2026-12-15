import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { Engine } from '../application/engine.js';
import { newId } from '../domain/ids.js';
import type { Transaction } from '../domain/transaction.js';
import type { Connector } from '../ports/connector.js';
import type { Store } from '../ports/store.js';
import { MemoryStore } from './memory-store.js';
import { SqliteStore } from './sqlite-store.js';

const dir = mkdtempSync(join(tmpdir(), 'passerelle-store-'));
after(() => rmSync(dir, { recursive: true, force: true }));

function tx(over: Partial<Transaction> = {}): Transaction {
  const now = new Date().toISOString();
  return {
    id: newId('pay'),
    object: 'payment',
    amount: 15000,
    currency: 'XAF',
    operator: 'mtn_momo',
    phone: '+237670000000',
    status: 'pending',
    failure_code: null,
    failure_message: null,
    reference: 'CMD-1042',
    description: null,
    metadata: { order: '1042' },
    operator_reference: null,
    payment_id: null,
    amount_refunded: 0,
    next_action: null,
    livemode: false,
    created_at: now,
    expires_at: now,
    updated_at: now,
    ...over,
  };
}

// Every store must pass the same contract, so the engine behaves the same whatever is plugged in.
const stores: [string, () => Store][] = [
  ['MemoryStore', () => new MemoryStore()],
  ['SqliteStore (:memory:)', () => new SqliteStore(':memory:')],
  ['SqliteStore (file)', () => new SqliteStore(join(dir, `${newId('db')}.db`))],
];

for (const [name, make] of stores) {
  describe(`${name} contract`, () => {
    test('saves, reads back and returns copies', async () => {
      const s = make();
      const t = tx();
      await s.save(t);
      const got = await s.get(t.id);
      assert.deepEqual(got, t);
      got!.metadata.order = 'changed';
      assert.equal((await s.get(t.id))!.metadata.order, '1042');
      assert.equal(await s.get('pay_missing'), null);
    });

    test('save replaces an existing transaction', async () => {
      const s = make();
      const t = tx();
      await s.save(t);
      await s.save({ ...t, status: 'failed', failure_code: 'timeout' });
      assert.equal((await s.get(t.id))!.failure_code, 'timeout');
      assert.equal((await s.listPending()).length, 0);
    });

    test('saveIfStatus is a compare and set', async () => {
      const s = make();
      const t = tx();
      await s.save(t);
      assert.equal(await s.saveIfStatus({ ...t, status: 'succeeded' }, 'pending'), true);
      assert.equal(await s.saveIfStatus({ ...t, status: 'failed' }, 'pending'), false);
      assert.equal((await s.get(t.id))!.status, 'succeeded');
      assert.equal(await s.saveIfStatus(tx(), 'pending'), false, 'unknown id');
    });

    test('lists by kind, newest first, with a limit', async () => {
      const s = make();
      const ids: string[] = [];
      for (let i = 0; i < 5; i++) {
        const t = tx({ id: `pay_${String(i).padStart(26, '0')}` });
        ids.push(t.id);
        await s.save(t);
      }
      await s.save(tx({ id: 'po_00000000000000000000000001', object: 'payout' }));
      const list = await s.list('payment', 3);
      assert.deepEqual(
        list.map((t) => t.id),
        ids.slice(2).reverse(),
      );
      assert.equal((await s.list('payout', 10)).length, 1);
    });

    test('lists pending transactions only', async () => {
      const s = make();
      const a = tx();
      await s.save(a);
      await s.save(tx({ status: 'succeeded' }));
      assert.deepEqual(
        (await s.listPending()).map((t) => t.id),
        [a.id],
      );
    });

    test('idempotency keys: reserve once, complete, release', async () => {
      const s = make();
      assert.equal(await s.reserveIdempotency('k1', 'f1'), true);
      assert.equal(await s.reserveIdempotency('k1', 'f1'), false);
      assert.deepEqual(await s.getIdempotency('k1'), { fingerprint: 'f1', transactionId: '' });
      await s.completeIdempotency('k1', { fingerprint: 'f1', transactionId: 'pay_1' });
      assert.deepEqual(await s.getIdempotency('k1'), { fingerprint: 'f1', transactionId: 'pay_1' });
      assert.equal(await s.reserveIdempotency('k2', 'f2'), true);
      await s.releaseIdempotency('k2');
      assert.equal(await s.getIdempotency('k2'), null);
      assert.equal(await s.reserveIdempotency('k2', 'f2'), true);
    });
  });
}

describe('SqliteStore on disk', () => {
  test('keeps transactions and keys across a restart', async () => {
    const file = join(dir, 'restart.db');
    const first = new SqliteStore(file);
    const t = tx();
    await first.save(t);
    await first.reserveIdempotency('CMD-1042', 'f');
    await first.completeIdempotency('CMD-1042', { fingerprint: 'f', transactionId: t.id });
    first.close();

    const second = new SqliteStore(file);
    assert.deepEqual(await second.get(t.id), t);
    assert.deepEqual(await second.getIdempotency('CMD-1042'), { fingerprint: 'f', transactionId: t.id });
    assert.equal((await second.listPending()).length, 1);
    second.close();
  });

  test('two processes sharing the file: one reservation, one final status', async () => {
    const file = join(dir, 'shared.db');
    const a = new SqliteStore(file);
    const b = new SqliteStore(file);
    const t = tx();
    await a.save(t);
    const reserved = await Promise.all([a.reserveIdempotency('same', 'f'), b.reserveIdempotency('same', 'f')]);
    assert.deepEqual(reserved.sort(), [false, true]);
    const moved = await Promise.all([
      a.saveIfStatus({ ...t, status: 'succeeded' }, 'pending'),
      b.saveIfStatus({ ...t, status: 'failed' }, 'pending'),
    ]);
    assert.equal(moved.filter(Boolean).length, 1);
    a.close();
    b.close();
  });

  test('the engine resumes pending payments after a restart', async () => {
    const file = join(dir, 'engine.db');
    const pending: Connector = {
      name: 'test',
      operator: 'mtn_momo',
      livemode: false,
      currencies: ['XAF'],
      supportsPayouts: false,
      async initiate() {
        return { operatorReference: 'op_1', status: 'pending' };
      },
      async getStatus() {
        return { operatorReference: 'op_1', status: 'pending' };
      },
    };
    const store = new SqliteStore(file);
    const engine = new Engine({ connectors: [pending], store });
    const created = await engine.create('payment', { amount: 500, currency: 'XAF', phone: '+237670000000' }, { idempotencyKey: 'k' });
    engine.close();
    store.close();

    const reopened = new SqliteStore(file);
    const again = new Engine({ connectors: [pending], store: reopened });
    assert.equal(await again.resume(), 1);
    assert.equal((await again.get(created.id)).status, 'pending');
    again.close();
    reopened.close();
  });
});
