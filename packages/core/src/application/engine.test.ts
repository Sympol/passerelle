import assert from 'node:assert/strict';
import { describe, mock, test } from 'node:test';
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

/**
 * Plays the engine with its default delays on a simulated clock. The operator answers `initiate` with an error it
 * may have acted on, `attemptMs` after each attempt, and knows the transaction `knownAfterMs` after the last one.
 */
async function playLostAnswer(play: { attemptMs: number; knownAfterMs: number; retries: boolean; lookupMs?: number; kind?: 'payment' | 'payout' }) {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.parse('2026-01-01T00:00:00Z') });
  const start = Date.now();
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  let lastAttemptEnd = 0;
  const op: Connector = {
    ...silentOperator(),
    supportsPayouts: true,
    idempotentInitiate: play.retries,
    async initiate() {
      await wait(play.attemptMs);
      lastAttemptEnd = Date.now();
      throw new ConnectorError('HTTP 503', true, undefined, true);
    },
    async findByRequestId() {
      const known = Date.now() - lastAttemptEnd >= play.knownAfterMs;
      if (play.lookupMs) await wait(play.lookupMs);
      return known ? { operatorReference: 'op-1', status: 'succeeded' } : null;
    },
  };
  const engine = new Engine({ connectors: [op] });
  const events: { type: string; code: string | null; afterLastAttemptMs: number }[] = [];
  engine.onEvent((e) => events.push({ type: e.type, code: e.data.failure_code, afterLastAttemptMs: Date.now() - lastAttemptEnd }));
  try {
    const created = engine.create(play.kind ?? 'payment', { amount: 500, currency: 'XAF', phone: '+237670000000' });
    while (Date.now() - start < 600_000) {
      mock.timers.tick(100);
      await new Promise((r) => setImmediate(r));
    }
    await created;
    return events;
  } finally {
    engine.close();
    mock.timers.reset();
  }
}

describe('Engine, how long a lost request is looked for', () => {
  test('the wait starts at the last attempt, not at the creation: retries do not use it up', async () => {
    // Four attempts cut after 20 s each: 80 s have passed before the first lookup.
    const events = await playLostAnswer({ attemptMs: 20_000, knownAfterMs: 60_000, retries: true });
    assert.deepEqual(
      events.map((e) => e.type),
      ['payment.succeeded'],
    );
  });

  test('an operator that was still processing when it answered with an error is not reported as failed', async () => {
    // Flutterwave answers 503 after about 28 s and says the request may still be processing.
    const events = await playLostAnswer({ attemptMs: 28_000, knownAfterMs: 60_000, retries: false });
    assert.deepEqual(
      events.map((e) => e.type),
      ['payment.succeeded'],
    );
  });

  test('a request the operator still does not know after the wait fails, within the delay of the payment', async () => {
    for (const retries of [true, false]) {
      const events = await playLostAnswer({ attemptMs: 20_000, knownAfterMs: Number.POSITIVE_INFINITY, retries });
      assert.equal(events.length, 1);
      assert.equal(events[0]!.type, 'payment.failed');
      assert.equal(events[0]!.code, 'operator_unavailable');
      assert.ok(events[0]!.afterLastAttemptMs >= 120_000, `failed ${events[0]!.afterLastAttemptMs} ms after the last attempt`);
    }
  });

  test('a payout is looked for until the end of its delay: a false failure would make the merchant pay twice', async () => {
    const late = await playLostAnswer({ kind: 'payout', attemptMs: 20_000, knownAfterMs: 200_000, retries: false });
    assert.deepEqual(
      late.map((e) => e.type),
      ['payout.succeeded'],
    );
    const never = await playLostAnswer({ kind: 'payout', attemptMs: 20_000, knownAfterMs: Number.POSITIVE_INFINITY, retries: false });
    assert.deepEqual(
      never.map((e) => [e.type, e.code]),
      [['payout.failed', 'operator_unavailable']],
    );
    assert.ok(never[0]!.afterLastAttemptMs >= 280_000, `failed ${never[0]!.afterLastAttemptMs} ms after the last attempt`);
  });

  test('an old lookup that found nothing does not fail a transaction another lookup has found since', async () => {
    let answerFirst = (_: null) => {};
    let lookups = 0;
    const op: Connector = {
      ...silentOperator(),
      findByRequestId: () =>
        lookups++ === 0 ? new Promise<null>((r) => (answerFirst = r)) : Promise.resolve({ operatorReference: 'op-1', status: 'pending' as const }),
      getStatus: async () => ({ operatorReference: 'op-1', status: 'pending' }),
    };
    const engine = new Engine({ connectors: [op], unknownOutcomeGraceMs: 0, pollIntervalMs: 60_000 });
    const { id } = await engine.create('payment', { amount: 500, currency: 'XAF', phone: '+237670000000' });
    const slow = engine.refresh(id);
    await new Promise((r) => setImmediate(r));
    await engine.refresh(id);
    answerFirst(null);
    await slow;
    engine.close();
    const tx = await engine.get(id);
    assert.equal(lookups, 2);
    assert.deepEqual([tx.status, tx.operator_reference], ['pending', 'op-1']);
  });

  test('a slow lookup counts from when the operator was asked, not from when it answered', async () => {
    const events = await playLostAnswer({ attemptMs: 1_000, knownAfterMs: 119_000, retries: false, lookupMs: 19_000 });
    assert.deepEqual(
      events.map((e) => e.type),
      ['payment.succeeded'],
    );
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
