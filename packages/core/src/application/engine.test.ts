import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ConnectorError } from '../domain/errors.js';
import type { PasserelleEvent } from '../domain/transaction.js';
import type { Connector } from '../ports/connector.js';
import { Engine } from './engine.js';

/** An operator that may have received the request but never answered, and cannot be asked by our id. */
function silentOperator(): Connector & { calls: number } {
  return {
    calls: 0,
    name: 'silent',
    operator: 'mtn_momo',
    livemode: false,
    currencies: ['XAF'],
    supportsPayouts: false,
    async initiate() {
      this.calls++;
      throw new ConnectorError('socket hang up', false, undefined, true);
    },
    async getStatus() {
      throw new Error('no reference yet');
    },
  };
}

describe('Engine, lost answers (ADR 0014)', () => {
  test('a request the operator may have received is kept, then reported unconfirmed, never failed', async () => {
    const op = silentOperator();
    const engine = new Engine({ connectors: [op], expireAfterMs: 30, pollIntervalMs: 5, maxPollIntervalMs: 10 });
    const events: PasserelleEvent[] = [];
    engine.onEvent((e) => events.push(e));
    const { transaction, replayed } = await engine.execute(
      'payment',
      { amount: 500, currency: 'XAF', phone: '+237670000000' },
      { idempotencyKey: 'order-7' },
    );
    assert.equal(transaction.status, 'pending');
    assert.equal(replayed, false);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal((await engine.get(transaction.id)).status, 'unconfirmed');
    assert.deepEqual(
      events.map((e) => e.type),
      ['payment.unconfirmed'],
    );

    // Retrying with the same key returns the same transaction: the operator is not asked to charge again.
    const again = await engine.execute('payment', { amount: 500, currency: 'XAF', phone: '+237670000000' }, { idempotencyKey: 'order-7' });
    assert.equal(again.transaction.id, transaction.id);
    assert.equal(op.calls, 1);
    engine.close();
  });
});

/** A payout operator that dedupes on our id; `initiate` throws the given errors in turn. */
function failingPayouts(...errors: ConnectorError[]): Connector & { calls: number } {
  return {
    ...silentOperator(),
    supportsPayouts: true,
    idempotentInitiate: true,
    async initiate() {
      throw errors[this.calls++];
    },
  };
}

describe('Engine, retried initiate', () => {
  const payout = { amount: 500, currency: 'XAF', phone: '+237670000000' } as const;

  test('an earlier attempt that may have reached the operator keeps the payout, even if the last error is final', async () => {
    const op = failingPayouts(new ConnectorError('reset', true, undefined, true), new ConnectorError('401 Unauthorized', false));
    const engine = new Engine({ connectors: [op], initiateRetryDelayMs: 1, expireAfterMs: 30, pollIntervalMs: 5, maxPollIntervalMs: 10 });
    const events: PasserelleEvent[] = [];
    engine.onEvent((e) => events.push(e));
    const tx = await engine.create('payout', payout);
    assert.equal(op.calls, 2);
    assert.equal(tx.status, 'pending');
    assert.equal(tx.operator_reference, null);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal((await engine.get(tx.id)).status, 'unconfirmed');
    assert.deepEqual(
      events.map((e) => e.type),
      ['payout.unconfirmed'],
    );
    engine.close();
  });

  test('a final error with no earlier doubt still answers 502 and saves nothing', async () => {
    const op = failingPayouts(new ConnectorError('401 Unauthorized', false));
    const engine = new Engine({ connectors: [op], initiateRetryDelayMs: 1 });
    await assert.rejects(engine.create('payout', payout), { status: 502, type: 'operator_error' });
    assert.equal(op.calls, 1);
    assert.deepEqual(await engine.list('payout'), []);
    engine.close();
  });
});

describe('Engine, connector requests', () => {
  test('tells the connector when it stops waiting', async () => {
    const op = silentOperator();
    let expiresAt: string | undefined;
    op.initiate = async (request) => {
      expiresAt = request.expiresAt;
      return { operatorReference: 'op-1', status: 'pending' };
    };
    const engine = new Engine({ connectors: [op] });
    const tx = await engine.create('payment', { amount: 500, currency: 'XAF', phone: '+237670000000' });
    engine.close();
    assert.equal(expiresAt, tx.expires_at);
  });
});
