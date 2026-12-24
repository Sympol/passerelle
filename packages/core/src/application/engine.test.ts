import assert from 'node:assert/strict';
import { describe, mock, test } from 'node:test';
import { MemoryStore } from '../adapters/memory-store.js';
import { ApiError, ConnectorError } from '../domain/errors.js';
import type { PasserelleEvent, Transaction } from '../domain/transaction.js';
import type { Connector, ConnectorResult } from '../ports/connector.js';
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

/** Two servers on one store, on a simulated clock. The first one can freeze: nothing it does reaches the store. */
async function twoServers(play: {
  initiate: () => Promise<ConnectorResult>;
  /** Set: a connector that can be retried, after this delay. */
  retryDelayMs?: number;
  /** Set: a connector that can look a request up by our id. */
  lookup?: () => ConnectorResult | null;
  status?: () => ConnectorResult;
  /** How far the clock of the first server is from the other one. */
  clockMs?: number;
  run: (s: {
    a: Engine;
    b: Engine;
    store: MemoryStore;
    freeze: (on: boolean) => void;
    pass: (ms: number, step?: number) => Promise<void>;
    ask: (e: Engine) => Promise<string>;
    stored: () => Promise<unknown[]>;
    events: string[];
    errors: string[];
    calls: () => number;
  }) => Promise<void>;
}) {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: Date.parse('2026-01-01T00:00:00Z') });
  let calls = 0;
  let frozen = false;
  const store = new MemoryStore();
  const cut = new Proxy(store, {
    get:
      (target, name: keyof MemoryStore) =>
      async (...args: never[]) => {
        if (frozen) throw new Error('store unreachable');
        // What the first server writes and reads back is dated by its own clock.
        const shift = (iso: string, by = play.clockMs ?? 0) => new Date(Date.parse(iso) + by).toISOString();
        if (name === 'touchSending') return target.touchSending(args[0]!, shift(args[1]!));
        if (name === 'get') {
          const tx = await target.get(args[0]!);
          return tx && { ...tx, updated_at: shift(tx.updated_at, -(play.clockMs ?? 0)) };
        }
        if (name === 'saveIfStatus') {
          const [tx, ...rest] = args as unknown as Parameters<MemoryStore['saveIfStatus']>;
          return target.saveIfStatus({ ...tx, updated_at: shift(tx.updated_at) }, ...rest);
        }
        if (name === 'saveSending') return target.saveSending({ ...(args[0]! as Transaction), updated_at: shift(new Date().toISOString()) }, args[1]);
        return (target[name] as (...a: never[]) => Promise<unknown>).apply(target, args);
      },
  });
  const op: Connector = {
    ...silentOperator(),
    idempotentInitiate: play.retryDelayMs !== undefined,
    initiate: () => {
      calls++;
      return play.initiate();
    },
    getStatus: async () => play.status?.() ?? { operatorReference: 'op-1', status: 'succeeded' },
    ...(play.lookup ? { findByRequestId: async () => play.lookup!() } : {}),
  };
  const events: string[] = [];
  const errors: string[] = [];
  const logger = { info() {}, warn() {}, error: (m: string) => void errors.push(m) };
  const a = new Engine({ connectors: [op], store: cut, logger, ...(play.retryDelayMs ? { initiateRetryDelayMs: play.retryDelayMs } : {}) });
  const b = new Engine({ connectors: [op], store, logger });
  for (const e of [a, b]) e.onEvent((x) => events.push(x.type));
  try {
    await play.run({
      a,
      b,
      store,
      events,
      errors,
      calls: () => calls,
      stored: async () => (await store.list('acct_default', 'payment', 10)).map((x) => [x.status, x.operator_reference]),
      freeze: (on) => {
        frozen = on;
      },
      pass: async (ms, step = 500) => {
        for (let t = 0; t < ms; t += step) {
          mock.timers.tick(step);
          await new Promise((r) => setImmediate(r));
        }
      },
      ask: (e) =>
        e.execute('payment', { amount: 500, currency: 'XAF', phone: '+237670000000' }, { idempotencyKey: 'k' }).then(
          (r) => `${r.transaction.status}${r.replayed ? ' replayed' : ''}`,
          (err) => `${err instanceof ApiError ? err.status : err}`,
        ),
    });
  } finally {
    a.close();
    b.close();
    mock.timers.reset();
  }
}
const after = <T>(ms: number, fn: () => T) =>
  new Promise<T>((resolve, reject) =>
    setTimeout(() => {
      try {
        resolve(fn());
      } catch (err) {
        reject(err);
      }
    }, ms),
  );
const accepted = (): ConnectorResult => ({ operatorReference: 'op-1', status: 'pending' });
const never = () => new Promise<never>(() => {});

describe('Engine, a request being sent by another server', () => {
  for (const clockMs of [0, -3_600_000, 3_600_000])
    test(`is left alone while its sender is alive, however long the operator takes (clock ${clockMs / 3_600_000} h away)`, async () => {
      await twoServers({
        clockMs,
        initiate: () => after(200_000, accepted),
        run: async ({ a, b, store, pass, ask, events, calls }) => {
          const first = ask(a);
          await pass(10_000);
          assert.equal(await b.resume(), 1);
          await pass(180_000);
          assert.equal(await ask(b), '409', 'still being sent after 190 s');
          assert.equal((await store.listSending()).length, 1);
          await pass(60_000);
          assert.equal(await first, 'pending');
          assert.deepEqual(events, ['payment.succeeded']);
          assert.equal(calls(), 1);
        },
      });
    });

  for (const clockMs of [0, 3_600_000])
    test(`is taken over by a server that keeps running, with no restart and no retry (clock ${clockMs / 3_600_000} h away)`, async () => {
      await twoServers({
        clockMs,
        initiate: never,
        lookup: () => ({ operatorReference: 'op-1', status: 'succeeded' }),
        run: async ({ a, b, freeze, pass, ask, events, calls }) => {
          await b.resume();
          await pass(200_000);
          void ask(a);
          await pass(1_000);
          freeze(true);
          await pass(120_000);
          assert.deepEqual(events, ['payment.succeeded']);
          assert.equal(calls(), 1);
        },
      });
    });

  test('is looked for from the moment it is taken over: the operator may still be processing it', async () => {
    const start = Date.parse('2026-01-01T00:00:00Z');
    await twoServers({
      initiate: never,
      lookup: () => (Date.now() - start > 262_000 ? { operatorReference: 'op-1', status: 'succeeded' } : null),
      run: async ({ a, b, freeze, pass, ask, events }) => {
        void ask(a);
        await pass(500);
        freeze(true);
        await b.resume();
        await pass(400_000);
        assert.deepEqual(events, ['payment.succeeded']);
      },
    });
  });

  test('is settled even if the server was down longer than it follows a transaction', async () => {
    await twoServers({
      initiate: never,
      lookup: () => ({ operatorReference: 'op-1', status: 'succeeded' }),
      run: async ({ a, b, freeze, pass, ask, stored }) => {
        void ask(a);
        await pass(500);
        freeze(true);
        mock.timers.tick(25 * 3_600_000);
        await b.resume();
        await pass(60_000);
        assert.deepEqual(await stored(), [['succeeded', 'op-1']]);
      },
    });
  });

  test('its late answer still counts after it was taken over', async () => {
    let paid = false;
    await twoServers({
      initiate: () => after(60_000, () => ({ ...accepted(), redirectUrl: 'https://pay.example/1' })),
      status: () => ({ operatorReference: 'op-1', status: paid ? 'succeeded' : 'pending' }),
      run: async ({ a, b, store, freeze, pass, ask, events, errors, calls }) => {
        const first = ask(a);
        await pass(500);
        freeze(true);
        assert.equal(await ask(b), '409', 'too early');
        await pass(20_000);
        assert.equal(await ask(b), '409', 'still too early');
        await pass(12_000);
        assert.equal(await ask(b), 'pending replayed');
        freeze(false);
        await pass(30_000);
        assert.equal(await first, 'pending');
        const [tx] = await store.list('acct_default', 'payment', 10);
        assert.deepEqual([tx!.operator_reference, tx!.next_action?.url], ['op-1', 'https://pay.example/1']);
        paid = true;
        await pass(60_000);
        assert.deepEqual(events, ['payment.succeeded']);
        assert.deepEqual(errors, []);
        assert.equal(calls(), 1);
      },
    });
  });

  test('its late answer is logged when it contradicts a final status, and only then', async () => {
    for (const status of ['succeeded', 'failed'] as const)
      await twoServers({
        initiate: () => after(100_000, accepted),
        lookup: () => ({ operatorReference: 'op-1', status }),
        run: async ({ a, b, freeze, pass, ask, events, errors }) => {
          const first = ask(a);
          await pass(500);
          freeze(true);
          await b.resume();
          await pass(60_000);
          assert.deepEqual(events, [`payment.${status}`]);
          freeze(false);
          await pass(60_000);
          assert.equal(await first, status);
          assert.deepEqual(events, [`payment.${status}`]);
          assert.equal(errors.length, status === 'failed' ? 1 : 0);
        },
      });
  });

  test('is not sent again by a sender that wakes up after it was taken over', async () => {
    await twoServers({
      retryDelayMs: 50_000,
      lookup: () => null,
      initiate: () =>
        after(1_000, () => {
          throw new ConnectorError('HTTP 503', true);
        }),
      run: async ({ a, b, freeze, pass, ask, stored, events, calls }) => {
        const first = ask(a);
        await pass(500);
        freeze(true);
        assert.equal(await ask(b), '409');
        await pass(35_000);
        assert.equal(await ask(b), 'pending replayed');
        freeze(false);
        await pass(300_000);
        assert.equal(calls(), 1, 'a second attempt could debit a customer already told it failed');
        assert.equal(await first, 'pending');
        assert.deepEqual(events, ['payment.failed']);
        assert.equal((await stored()).length, 1);
      },
    });
  });

  test('is not sent again, nor forgotten, when the store cannot be asked before a new attempt', async () => {
    let received = false;
    await twoServers({
      retryDelayMs: 10_000,
      lookup: () => (received ? { operatorReference: 'op-1', status: 'succeeded' } : null),
      initiate: () =>
        after(1_000, () => {
          received = true;
          throw new ConnectorError('socket hang up', true, undefined, true);
        }),
      run: async ({ a, freeze, pass, ask, stored, events, calls }) => {
        const first = ask(a);
        await pass(2_000);
        freeze(true);
        await pass(15_000);
        assert.match(await first, /store unreachable/);
        freeze(false);
        await pass(30_000);
        assert.equal(calls(), 1);
        assert.deepEqual(await stored(), [['succeeded', 'op-1']]);
        assert.equal(await ask(a), 'succeeded replayed');
        assert.deepEqual(events, ['payment.succeeded']);
      },
    });
  });

  test('refused after it was taken over: the merchant may have seen it, so it fails instead of vanishing', async () => {
    await twoServers({
      initiate: () =>
        after(60_000, () => {
          throw new ConnectorError('HTTP 400', false);
        }),
      run: async ({ a, b, freeze, pass, ask, stored, events }) => {
        const first = ask(a);
        await pass(500);
        freeze(true);
        assert.equal(await ask(b), '409');
        await pass(35_000);
        assert.equal(await ask(b), 'pending replayed');
        freeze(false);
        await pass(30_000);
        assert.equal(await first, 'failed');
        assert.deepEqual(events, ['payment.failed']);
        assert.equal((await stored()).length, 1);
      },
    });
  });

  test('refused after it was taken over, but the operator has it: the operator is right', async () => {
    let paid = false;
    await twoServers({
      initiate: () =>
        after(60_000, () => {
          throw new ConnectorError('HTTP 409', false);
        }),
      lookup: () => ({ operatorReference: 'op-1', status: 'pending' }),
      status: () => ({ operatorReference: 'op-1', status: paid ? 'succeeded' : 'pending' }),
      run: async ({ a, b, freeze, pass, ask, events }) => {
        const first = ask(a);
        await pass(500);
        freeze(true);
        await b.resume();
        await pass(40_000);
        freeze(false);
        await pass(30_000);
        assert.equal(await first, 'pending');
        paid = true;
        await pass(60_000);
        assert.deepEqual(events, ['payment.succeeded']);
      },
    });
  });

  test("a store that fails when the answer arrives frees nothing, and the operator's reference is not lost", async () => {
    await twoServers({
      initiate: () => after(1_000, accepted), // no lookup: this answer is the only way to know
      run: async ({ a, freeze, pass, ask, stored, events, calls }) => {
        const first = ask(a);
        await pass(500);
        freeze(true);
        await pass(1_000);
        assert.match(await first, /store unreachable/);
        await pass(90_000);
        freeze(false);
        assert.equal(await ask(a), '409');
        await pass(10_000);
        assert.deepEqual(await stored(), [['succeeded', 'op-1']]);
        assert.equal(await ask(a), 'succeeded replayed', 'without a restart');
        assert.equal(calls(), 1);
        assert.deepEqual(events, ['payment.succeeded']);
      },
    });
  });

  test('is followed by the server that resumed meanwhile, if its sender saved it then stopped', async () => {
    await twoServers({
      initiate: () => after(10_000, accepted),
      run: async ({ a, b, store, freeze, pass, ask, events }) => {
        const first = ask(a);
        await pass(500);
        await b.resume();
        await pass(10_000);
        assert.equal(await first, 'pending');
        a.close();
        freeze(true);
        const failOnce = mock.method(store, 'listSending', async () => {
          failOnce.mock.restore();
          throw new Error('store unreachable');
        });
        await pass(80_000);
        assert.equal(failOnce.mock.callCount(), 1);
        assert.deepEqual(events, ['payment.succeeded']);
      },
    });
  });

  test('is seen by a server that resumes at the very moment it stops being sent', async () => {
    await twoServers({
      initiate: () => after(1_000, accepted),
      run: async ({ a, store, freeze, pass, ask, events }) => {
        const first = ask(a);
        await pass(500);
        let reads = 0;
        const b = new Engine({
          connectors: [{ ...silentOperator(), getStatus: async () => ({ operatorReference: 'op-1', status: 'succeeded' }) }],
          store: new Proxy(store, {
            get:
              (target, name: keyof MemoryStore) =>
              async (...args: never[]) => {
                const value = await (target[name] as (...a: never[]) => Promise<unknown>).apply(target, args);
                if ((name === 'listSending' || name === 'listOpen') && ++reads === 1) {
                  await pass(1_000); // the answer is stored between the two reads
                  a.close();
                  freeze(true);
                }
                return value;
              },
          }),
        });
        b.onEvent((e) => events.push(e.type));
        assert.equal(await b.resume(), 1);
        assert.equal(await first, 'pending');
        await pass(40_000);
        b.close();
        assert.deepEqual(events, ['payment.succeeded']);
      },
    });
  });

  test('is checked as soon as it is sent, even if its own server resumed meanwhile', async () => {
    await twoServers({
      initiate: () => after(3_000, accepted),
      run: async ({ a, pass, ask, events }) => {
        const first = ask(a);
        await pass(500);
        await a.resume();
        await pass(5_000);
        assert.equal(await first, 'pending');
        assert.deepEqual(events, ['payment.succeeded']);
      },
    });
  });
});

describe('Engine, a transaction followed by another server', () => {
  test('is settled when that server dies, with no restart, no retry and one event', async () => {
    let paid = false;
    await twoServers({
      initiate: async () => accepted(),
      status: () => ({ operatorReference: 'op-1', status: paid ? 'succeeded' : 'pending' }),
      run: async ({ a, b, freeze, pass, ask, stored, events }) => {
        await b.resume();
        assert.equal(await ask(a), 'pending');
        await pass(5_000);
        a.close();
        freeze(true);
        paid = true;
        await pass(121_000);
        assert.deepEqual(await stored(), [['succeeded', 'op-1']]);
        await pass(600_000);
        assert.deepEqual(events, ['payment.succeeded']);
      },
    });
  });

  for (const when of ['it was sent', 'it was being sent'] as const)
    test(`is settled after a retry by a server that never called resume(), if the first one died once ${when}`, async () => {
      let paid = false;
      await twoServers({
        initiate: () => (when === 'it was sent' ? after(500, accepted) : never()),
        lookup: accepted,
        status: () => ({ operatorReference: 'op-1', status: paid ? 'succeeded' : 'pending' }),
        run: async ({ a, b, store, freeze, pass, ask, events }) => {
          void ask(a);
          await pass(1_000);
          a.close();
          freeze(true);
          assert.equal(await ask(b), when === 'it was sent' ? 'pending replayed' : '409');
          const failOnce = mock.method(store, 'listSending', async () => {
            failOnce.mock.restore();
            throw new Error('store unreachable');
          });
          await pass(45_000);
          paid = true;
          await pass(45_000);
          assert.deepEqual(events, ['payment.succeeded']);
        },
      });
    });

  test('is reported unconfirmed when that server dies and the operator never answers, then still checked', async () => {
    let status: ConnectorResult['status'] = 'pending';
    await twoServers({
      initiate: async () => accepted(),
      status: () => ({ operatorReference: 'op-1', status }),
      run: async ({ a, b, freeze, pass, ask, events }) => {
        await b.resume();
        await ask(a);
        a.close();
        freeze(true);
        await pass(410_000);
        assert.deepEqual(events, [], 'the server that follows it has 2 more minutes to say it');
        await pass(130_000);
        assert.deepEqual(events, ['payment.unconfirmed']);
        await pass(3_600_000);
        status = 'succeeded';
        await pass(121_000);
        assert.deepEqual(events, ['payment.unconfirmed', 'payment.succeeded']);
      },
    });
  });

  test('is left alone after the reconciliation window, unless it was never reported unconfirmed', async () => {
    let checks = 0;
    await twoServers({
      initiate: async () => accepted(),
      status: () => {
        checks++;
        return accepted();
      },
      run: async ({ a, b, store, freeze, pass, ask, events }) => {
        await ask(a);
        a.close();
        freeze(true);
        mock.timers.tick(30 * 3_600_000);
        const listed = mock.method(store, 'listOpen', async () => []);
        await b.resume(); // as if it had been created just after this read
        listed.mock.restore();
        await pass(121_000);
        assert.deepEqual(events, ['payment.unconfirmed']);
        const before = checks;
        await pass(600_000);
        assert.equal(checks, before);
      },
    });
  });

  for (const met of ['while it was running', 'when it started', 'through a retry', 'through a refresh', 'while it was being sent'] as const)
    test(`is not failed by a server whose clock is ahead and that met it ${met}: its own server decides first`, async () => {
      const start = Date.parse('2026-01-01T00:00:00Z');
      const sendingMs = met === 'while it was being sent' ? 40_000 : 500;
      await twoServers({
        clockMs: -119_000, // the clock of `a`, so `b` is almost 2 minutes ahead of it
        initiate: () =>
          after(sendingMs, () => {
            throw new ConnectorError('socket hang up', false, undefined, true);
          }),
        lookup: () => (Date.now() - start > sendingMs + 110_000 ? { operatorReference: 'op-1', status: 'succeeded' } : null),
        run: async ({ a, b, pass, ask, events }) => {
          if (met === 'while it was running') await b.resume();
          const first = ask(a);
          await pass(5_000);
          if (met === 'when it started' || met === 'while it was being sent') await b.resume();
          if (met === 'through a retry') assert.equal(await ask(b), 'pending replayed');
          if (met === 'through a refresh') {
            await pass(40_000);
            const [tx] = await b.list('payment');
            assert.equal((await b.refresh(tx!.id)).status, 'pending');
          }
          await pass(300_000);
          assert.equal(await first, 'pending');
          assert.deepEqual(events, ['payment.succeeded']);
        },
      });
    });

  test('is not failed by its own server either, if another one took it over and dated it', async () => {
    const start = Date.parse('2026-01-01T00:00:00Z');
    await twoServers({
      clockMs: 119_000, // `a` is almost 2 minutes ahead of `b`
      initiate: () =>
        after(60_000, () => {
          throw new ConnectorError('socket hang up', false, undefined, true);
        }),
      lookup: () => (Date.now() - start > 120_000 ? { operatorReference: 'op-1', status: 'succeeded' } : null),
      run: async ({ a, b, freeze, pass, ask, events }) => {
        const first = ask(a);
        await pass(500);
        freeze(true); // no sign of life
        await b.resume();
        await pass(40_000);
        freeze(false);
        await pass(260_000);
        assert.equal(await first, 'pending');
        assert.deepEqual(events, ['payment.succeeded']);
      },
    });
  });

  test('is followed by its own server, even if that one was looking at it when it stopped being sent', async () => {
    let checks = 0;
    await twoServers({
      initiate: async () => accepted(),
      status: () => {
        checks++;
        return accepted();
      },
      run: async ({ a, store, pass, ask, events }) => {
        await a.resume();
        await pass(59_000);
        // The minute's list is read just after the write, whose answer takes a while.
        const write = store.saveIfStatus.bind(store);
        mock.method(store, 'saveIfStatus', async (...args: Parameters<typeof write>) => {
          const written = await write(...args);
          if (args[1] === 'sending') await after(3_000, () => {});
          return written;
        });
        const read = store.get.bind(store);
        const look = mock.method(store, 'get', (id: string) => {
          look.mock.restore();
          return after(6_000, () => read(id));
        });
        void ask(a);
        await pass(302_000);
        assert.ok(checks > 12, `${checks} checks`);
        assert.deepEqual(events, ['payment.unconfirmed']);
      },
    });
  });

  test('is still decided at the exact time by its own server after a retry in the middle of a check', async () => {
    await twoServers({
      initiate: async () => accepted(),
      status: accepted,
      run: async ({ a, store, pass, ask, events }) => {
        await ask(a);
        const read = store.get.bind(store);
        let retried = false;
        mock.method(store, 'get', async (id: string) => {
          if (!retried) {
            retried = true;
            assert.equal(await ask(a), 'pending replayed');
          }
          return read(id);
        });
        await pass(302_000);
        assert.ok(retried);
        assert.deepEqual(events, ['payment.unconfirmed']);
      },
    });
  });

  test('is reported unconfirmed even if the reconciliation window ends before the 2 minutes', async () => {
    await twoServers({
      initiate: async () => accepted(),
      status: accepted,
      run: async ({ a, store, freeze, pass, ask, events }) => {
        await ask(a);
        a.close();
        freeze(true);
        const op: Connector = { ...silentOperator(), getStatus: async () => accepted() };
        const other = new Engine({ connectors: [op], store, reconcileWindowMs: 0 });
        other.onEvent((e) => events.push(e.type));
        await ask(other); // a retry, and no resume()
        await pass(450_000);
        other.close();
        assert.deepEqual(events, ['payment.unconfirmed']);
      },
    });
  });

  test('is not judged by a server that only has test keys', async () => {
    await twoServers({
      initiate: async () => {
        throw new ConnectorError('socket hang up', false, undefined, true);
      },
      lookup: () => {
        throw new ConnectorError('HTTP 503', true);
      },
      run: async ({ a, store, pass, ask, stored }) => {
        await ask(a);
        const [tx] = await store.list('acct_default', 'payment', 1);
        const sandbox: Connector = { ...silentOperator(), livemode: !tx!.livemode, findByRequestId: async () => null };
        let asked = 0;
        const lookUp = sandbox.findByRequestId!;
        sandbox.findByRequestId = (request) => {
          asked++;
          return lookUp(request);
        };
        const other = new Engine({ connectors: [sandbox], store });
        await other.resume();
        await other.refresh(tx!.id);
        await pass(290_000);
        other.close();
        assert.equal(asked, 0);
        assert.deepEqual(await stored(), [['pending', null]]);
      },
    });
  });

  test('is looked at again a minute after a read that failed, however long it took', async () => {
    let paid = false;
    await twoServers({
      initiate: async () => accepted(),
      status: () => ({ operatorReference: 'op-1', status: paid ? 'succeeded' : 'pending' }),
      run: async ({ a, b, store, freeze, pass, ask, events }) => {
        await b.resume();
        await ask(a);
        a.close();
        freeze(true);
        // Reading what is being sent always fails here, after 45 s. One look then fails to read its transaction.
        const read = mock.method(store, 'listSending', () => after(45_000, () => assert.fail('connection lost')));
        const look = mock.method(store, 'get', async () => {
          look.mock.restore();
          throw new Error('connection lost');
        });
        await pass(170_000);
        assert.equal(look.mock.callCount(), 1);
        paid = true;
        await pass(110_000);
        assert.ok(read.mock.callCount() >= 2);
        assert.deepEqual(events, ['payment.succeeded']);
      },
    });
  });

  test('is not looked at twice at the same time, however long the store takes to write', async () => {
    await twoServers({
      initiate: async () => accepted(),
      run: async ({ a, b, store, freeze, pass, ask, events }) => {
        await b.resume();
        await ask(a);
        a.close();
        freeze(true);
        const write = store.saveIfStatus.bind(store);
        const slow = mock.method(store, 'saveIfStatus', (...args: Parameters<typeof write>) => after(600_000, () => write(...args)));
        await pass(660_000);
        assert.equal(slow.mock.callCount(), 1);
        await pass(60_000);
        assert.deepEqual(events, ['payment.succeeded']);
      },
    });
  });

  test('costs the operator one check a minute per other server, spread over the minute', async () => {
    mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: Date.parse('2026-01-01T00:00:00Z') });
    const store = new MemoryStore();
    const counted = () => {
      const op = { ...silentOperator(), checks: 0, initiate: async () => accepted() };
      op.getStatus = async () => {
        op.checks++;
        return accepted();
      };
      return op;
    };
    const [mine, other] = [counted(), counted()];
    const a = new Engine({ connectors: [mine], store });
    const b = new Engine({ connectors: [other], store });
    await b.resume();
    for (let i = 0; i < 60; i++) await a.create('payment', { amount: 500, currency: 'XAF', phone: '+237670000000' });
    let most = 0;
    for (let s = 0; s < 240; s++) {
      const before = other.checks;
      mock.timers.tick(1_000);
      for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r));
      most = Math.max(most, other.checks - before);
    }
    const followed = mine.checks;
    a.close();
    b.close();
    mock.timers.reset();
    assert.equal(other.checks, 180, '3 minutes: the first one only waits');
    assert.ok(most <= 2, `${most} in one second`);
    assert.ok(followed > 180 * 2, `the server that follows them checks more often: ${followed}`);
  });
});

test('a server alone checks its transactions no more than before it looked after others', async () => {
  const checks: number[] = [];
  for (const looks of [false, true]) {
    await twoServers({
      initiate: async () => accepted(),
      status: () => {
        checks[Number(looks)] = (checks[Number(looks)] ?? 0) + 1;
        return accepted();
      },
      run: async ({ a, pass, ask }) => {
        if (looks) await a.resume(); // what starts the sweep
        await ask(a);
        await pass(900_000);
      },
    });
  }
  assert.ok(checks[0]! > 20);
  assert.equal(checks[1], checks[0]);
});

describe('Engine, a change of status whose write reported an error', () => {
  // What the merchant must get in the end: one event for each status, whatever the database did.
  const cases: [title: string, landsMs: number | null, awayMs: number][] = [
    ['it went through', 0, 0],
    ['it goes through later', 20_000, 0],
    ['it goes through after 20 minutes, before those that wait behind it', 1_200_000, 0],
    ['it did not go through', null, 0],
    ['it went through, then the database was away for an hour', 0, 3_600_000],
  ];
  for (const [title, landsMs, awayMs] of cases)
    for (const status of ['succeeded', 'unconfirmed'] as const)
      test(`${title}: one ${status} event`, async () => {
        await twoServers({
          initiate: async () => accepted(),
          status: () => (status === 'succeeded' ? { operatorReference: 'op-1', status } : accepted()),
          run: async ({ a, store, freeze, pass, ask, stored, events, errors }) => {
            const dates: string[] = [];
            a.onEvent((e) => dates.push(e.created_at));
            const write = store.saveIfStatus.bind(store);
            let broke: Promise<unknown> | undefined;
            store.saveIfStatus = async (...args) => {
              if (args[0].status !== status) return write(...args);
              if (broke) return broke.then(() => write(...args));
              broke = landsMs === null ? Promise.resolve() : landsMs ? after(landsMs, () => write(...args)) : write(...args);
              if (awayMs) freeze(true);
              throw new Error('connection lost');
            };
            await ask(a);
            await pass(302_000);
            assert.ok(broke);
            await pass(awayMs + (landsMs ?? 0), 5_000);
            freeze(false);
            await pass(90_000);
            assert.deepEqual(await stored(), [[status, 'op-1']]);
            assert.deepEqual(events, [`payment.${status}`]);
            const [tx] = await store.list('acct_default', 'payment', 1);
            const last = (await store.listTransitions(tx!.id)).at(-1);
            assert.deepEqual(dates, [last!.created_at], 'dated when it changed, not when it could be told');
            if (status === 'unconfirmed') assert.ok(errors.length > 0, 'the error is logged');
            const reads = mock.method(store, 'listTransitions');
            await pass(30_000);
            assert.equal(reads.mock.callCount(), 0, 'and nothing is looked for any more');
          },
        });
      });

  test('a database that refuses writes for an hour is not asked more and more often, and gets one event', async () => {
    await twoServers({
      initiate: async () => accepted(),
      run: async ({ a, store, pass, ask, events }) => {
        await ask(a);
        const refuse = mock.method(store, 'saveIfStatus', async () => {
          throw new Error('cannot execute UPDATE in a read-only transaction');
        });
        const reads = mock.method(store, 'listTransitions');
        await pass(3_600_000);
        assert.ok(refuse.mock.callCount() > 100);
        // Two changes are refused: to `succeeded`, and to `unconfirmed` at the delay.
        assert.ok(reads.mock.callCount() <= 2 * 720, `${reads.mock.callCount()} reads, one every 5 s and per change at most`);
        refuse.mock.restore();
        await pass(60_000);
        assert.deepEqual(events, ['payment.succeeded']);
        const before = reads.mock.callCount();
        await pass(60_000);
        assert.equal(reads.mock.callCount(), before);
      },
    });
  });

  test('a status that another server already changed again when the write is found still has its event', async () => {
    let paid = false;
    await twoServers({
      initiate: async () => accepted(),
      status: () => ({ operatorReference: 'op-1', status: paid ? 'succeeded' : 'pending' }),
      run: async ({ a, b, store, pass, ask, events }) => {
        await ask(a);
        const dates: string[] = [];
        for (const e of [a, b]) e.onEvent((x) => dates.push(x.created_at));
        const write = store.saveIfStatus.bind(store);
        let first: (() => Promise<unknown>) | undefined;
        const lost = mock.method(store, 'saveIfStatus', async (...args: Parameters<typeof write>) => {
          if (args[0].status === 'unconfirmed') first ??= () => write(...args);
          throw new Error('connection lost');
        });
        const [tx] = await store.list('acct_default', 'payment', 1);
        await pass(332_000); // two attempts to `unconfirmed`
        paid = true;
        await a.refresh(tx!.id); // one to `succeeded`
        assert.equal(lost.mock.callCount(), 3);
        lost.mock.restore();
        await first!();
        await b.refresh(tx!.id);
        await pass(60_000);
        assert.deepEqual(events, ['payment.succeeded', 'payment.unconfirmed']);
        const log = await store.listTransitions(tx!.id);
        assert.deepEqual(dates, [log[2]!.created_at, log[1]!.created_at]);
      },
    });
  });

  test('the event says what is stored, even if a later attempt had another reason', async () => {
    let known = false;
    await twoServers({
      initiate: async () => {
        throw new ConnectorError('socket hang up', false, undefined, true);
      },
      lookup: () => (known ? { operatorReference: 'op-1', status: 'failed', failureCode: 'insufficient_funds', failureMessage: 'Low' } : null),
      run: async ({ a, store, pass, ask }) => {
        await ask(a);
        const told: Transaction[] = [];
        a.onEvent((e) => told.push(e.data));
        const write = store.saveIfStatus.bind(store);
        let land: (() => Promise<unknown>) | undefined;
        const lost = mock.method(store, 'saveIfStatus', async (...args: Parameters<typeof write>) => {
          if (args[0].status !== 'failed') return write(...args);
          if (land) await land();
          land = () => write(...args);
          known = true;
          throw new Error('connection lost');
        });
        await pass(240_000);
        assert.ok(lost.mock.callCount() > 2);
        const [tx] = await store.list('acct_default', 'payment', 1);
        assert.equal(tx!.failure_code, 'operator_unavailable');
        assert.deepEqual(told, [tx]);
      },
    });
  });

  test('two writes that report an error, and a log that is slow to read, give one event', async () => {
    await twoServers({
      initiate: async () => accepted(),
      run: async ({ a, store, pass, ask, events }) => {
        await ask(a);
        const [tx] = await store.list('acct_default', 'payment', 1);
        const write = store.saveIfStatus.bind(store);
        const lost = mock.method(store, 'saveIfStatus', async (...args: Parameters<typeof write>) => {
          if (lost.mock.callCount() > 0) await after(7_000, () => {});
          await write(...args);
          throw new Error('connection lost');
        });
        const log = store.listTransitions.bind(store);
        mock.method(store, 'listTransitions', (id: string) => after(12_000, () => log(id)));
        const both = Promise.allSettled([a.refresh(tx!.id), a.refresh(tx!.id)]);
        await pass(60_000);
        await both;
        assert.equal(lost.mock.callCount(), 2);
        assert.deepEqual(events, ['payment.succeeded']);
      },
    });
  });
});

describe('Engine, when the database fails', () => {
  test('an open transaction is still followed after an outage, without a restart', async () => {
    let paid = false;
    for (const outageMs of [5_000, 60_000, 400_000]) {
      paid = false;
      await twoServers({
        initiate: async () => accepted(),
        status: () => ({ operatorReference: 'op-1', status: paid ? 'succeeded' : 'pending' }),
        run: async ({ a, freeze, pass, ask, events }) => {
          assert.equal(await ask(a), 'pending');
          freeze(true);
          paid = true;
          await pass(outageMs); // the longest one covers the end of the delay of the payment
          freeze(false);
          await pass(31_000);
          assert.deepEqual(events, ['payment.succeeded'], `after ${outageMs} ms`);
        },
      });
    }
  });

  for (const [title, answered] of [
    ['accepted', true],
    ['lost', false],
  ] as const)
    test(`a request that vanished from the database during the call is stored again (${title})`, async () => {
      await twoServers({
        initiate: () =>
          after(5_000, () => {
            if (answered) return accepted();
            throw new ConnectorError('socket hang up', false, undefined, true);
          }),
        lookup: () => ({ operatorReference: 'op-1', status: 'succeeded' }),
        run: async ({ a, store, pass, ask, stored, events, calls }) => {
          const first = ask(a);
          await pass(1_000);
          // What a failover to a late replica does.
          const [tx] = await store.listSending();
          assert.equal(await store.discardSending(tx!, 'k'), true);
          await pass(4_500);
          assert.equal(await first, 'pending');
          await pass(10_000);
          assert.deepEqual(await stored(), [['succeeded', 'op-1']]);
          assert.equal(await ask(a), 'succeeded replayed', 'its key too');
          assert.equal(calls(), 1);
          assert.deepEqual(events, ['payment.succeeded']);
        },
      });
    });

  test('a request that vanished is kept even if a retry took its key meanwhile', async () => {
    await twoServers({
      initiate: () => after(5_000, accepted),
      run: async ({ a, b, store, pass, ask, stored }) => {
        const first = ask(a);
        await pass(1_000);
        const [tx] = await store.listSending();
        await store.discardSending(tx!, 'k');
        const second = ask(b);
        await pass(10_000);
        assert.deepEqual([await first, await second], ['pending', 'pending']);
        assert.equal((await stored()).length, 2, 'the operator has both: both are shown');
      },
    });
  });

  test('one read stuck for minutes does not put the next look off for hours', async () => {
    await twoServers({
      initiate: never,
      lookup: () => ({ operatorReference: 'op-1', status: 'succeeded' }),
      run: async ({ a, b, store, freeze, pass, ask, events }) => {
        await b.resume();
        const stuck = mock.method(store, 'listSending', async () => {
          stuck.mock.restore();
          return after(900_000, () => []);
        });
        await pass(61_000 + 900_000);
        assert.equal(stuck.mock.callCount(), 1);
        void ask(a);
        await pass(500);
        freeze(true);
        await pass(700_000);
        assert.deepEqual(events, ['payment.succeeded']);
      },
    });
  });

  test('a slow store is asked less often', async () => {
    await twoServers({
      initiate: never,
      run: async ({ b, store, pass }) => {
        await b.resume();
        const slow = mock.method(store, 'listSending', () => after(2_000, () => []));
        await pass(240_000);
        assert.equal(slow.mock.callCount(), 1, '2 s of reading, then at least 200 s of rest');
        await pass(90_000);
        assert.equal(slow.mock.callCount(), 2);
      },
    });
  });

  test('nothing goes on after close(), even what was running', async () => {
    await twoServers({
      initiate: () => after(1_000, accepted),
      run: async ({ a, b, store, freeze, pass, ask }) => {
        const first = ask(a);
        await pass(500);
        const resuming = b.resume();
        b.close();
        await resuming;
        freeze(true);
        a.close();
        await pass(1_000);
        assert.match(await first, /store unreachable/);
        const reads = mock.method(store, 'listSending');
        const writes = mock.method(store, 'saveIfStatus');
        freeze(false);
        await pass(300_000);
        assert.deepEqual([reads.mock.callCount(), writes.mock.callCount()], [0, 0]);
      },
    });
  });

  test('an answer that waits for the store is not dropped by a check that was running', async () => {
    await twoServers({
      initiate: () => after(300_200, accepted), // just after the delay of the payment, with no lookup
      run: async ({ a, b, store, freeze, pass, ask, stored }) => {
        const first = ask(a);
        await pass(500);
        freeze(true); // no sign of life: the other server takes it over, then stops
        await b.resume();
        await pass(40_000);
        b.close();
        freeze(false);
        await a.resume();
        // At the end of the delay, the check of `a` is slow to write, and the answer arrives.
        const write = store.saveIfStatus.bind(store);
        mock.method(store, 'saveIfStatus', async (...args: Parameters<typeof write>) => {
          if (args[0].status === 'unconfirmed' && !args[0].operator_reference) await after(2_000, () => {});
          else if (Date.now() < Date.parse('2026-01-01T00:05:02Z')) throw new Error('store unreachable');
          return write(...args);
        });
        await pass(262_000);
        assert.match(await first, /store unreachable/);
        await pass(60_000);
        assert.deepEqual(await stored(), [['succeeded', 'op-1']]);
      },
    });
  });

  test('a closed engine says so, instead of following nothing', async () => {
    const engine = new Engine({ connectors: [silentOperator()] });
    engine.close();
    await assert.rejects(() => engine.resume(), /closed/);
  });

  test('a late answer is added even if the status moves while it is written', async () => {
    await twoServers({
      initiate: () => after(60_000, accepted),
      status: accepted,
      run: async ({ a, b, store, freeze, pass, ask, stored }) => {
        const first = ask(a);
        await pass(500);
        freeze(true);
        await b.resume();
        await pass(40_000);
        freeze(false);
        const write = store.saveIfStatus.bind(store);
        const race = mock.method(store, 'saveIfStatus', async (...args: Parameters<typeof write>) => {
          if (args[0].operator_reference !== 'op-1' || args[1] !== 'pending') return write(...args);
          race.mock.restore();
          const [tx] = await store.list('acct_default', 'payment', 10);
          await write({ ...tx!, status: 'unconfirmed' }, 'pending');
          return write(...args);
        });
        await pass(30_000);
        assert.equal(await first, 'unconfirmed');
        assert.deepEqual(await stored(), [['unconfirmed', 'op-1']]);
      },
    });
  });
});

test('an event listener that throws keeps the event from nobody, and does not hide the payment', async () => {
  const got: string[] = [];
  const op: Connector = { ...silentOperator(), initiate: async () => ({ operatorReference: 'op-1', status: 'succeeded' }) };
  const engine = new Engine({ connectors: [op], publishers: [{ publish: (e) => void got.push(`webhook ${e.type}`) }] });
  engine.onEvent(() => {
    throw new Error('bug in the merchant code');
  });
  engine.onEvent((e) => void got.push(`listener ${e.type}`));
  const tx = await engine.create('payment', { amount: 500, currency: 'XAF', phone: '+237670000000' });
  engine.close();
  assert.equal(tx.status, 'succeeded');
  assert.deepEqual(got, ['listener payment.succeeded', 'webhook payment.succeeded']);
});

test('an event whose write reported an error is left to its queue, under the id that listeners get', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() });
  const store = new MemoryStore();
  const write = store.saveIfStatus.bind(store);
  store.saveIfStatus = async (...args) => {
    const done = await write(...args);
    if (args[3]) throw new Error('connection lost');
    return done;
  };
  const op: Connector = { ...silentOperator(), initiate: async () => ({ operatorReference: 'op-1', status: 'succeeded' }) };
  const sent: string[] = [];
  const heard: string[] = [];
  const engine = new Engine({ connectors: [op], store, publishers: [{ targets: ['shop'], publish: (e) => void sent.push(e.id) }] });
  engine.onEvent((e) => void heard.push(e.id));
  await engine.create('payment', { amount: 500, currency: 'XAF', phone: '+237670000000' }).catch(() => {});
  mock.timers.tick(5_000);
  await new Promise((r) => setImmediate(r));
  mock.timers.tick(25_000);
  const queued = await store.takeDeliveries('shop', 10);
  engine.close();
  mock.timers.reset();
  assert.equal(heard.length, 1);
  assert.deepEqual([sent, queued.map((q) => q.delivery.eventId)], [[], heard]);
});

describe('Engine, what is left when a request does not go through', () => {
  const input = { amount: 500, currency: 'XAF', phone: '+237670000000' } as const;

  test('a first write that reported an error leaves nothing, even if it lands later: the operator was not called', async () => {
    for (const late of [false, true]) {
      mock.timers.enable({ apis: ['setTimeout'] });
      const store = new MemoryStore();
      const save = store.saveSending.bind(store);
      let land = async () => {};
      store.saveSending = async (...args) => {
        land = async () => void (await save(...args));
        if (!late) await land();
        throw new Error('connection lost');
      };
      const op = silentOperator();
      const engine = new Engine({ connectors: [op], store });
      await assert.rejects(() => engine.create('payment', input, { idempotencyKey: 'k' }), /connection lost/);
      if (late) {
        await land();
        assert.equal((await store.listSending()).length, 1);
        mock.timers.tick(5_000);
      }
      engine.close();
      mock.timers.reset();
      assert.equal(op.calls, 0);
      assert.deepEqual(await store.listSending(), []);
      assert.equal(await store.getIdempotency('acct_default', 'k'), null);
    }
  });

  test('a request that the store took longer than its delay to save is not sent: the merchant may have paid again', async () => {
    await twoServers({
      initiate: async () => accepted(),
      run: async ({ a, store, pass, ask, stored, calls }) => {
        const save = store.saveSending.bind(store);
        const slow = mock.method(store, 'saveSending', (...args: Parameters<typeof save>) => after(600_000, () => save(...args)));
        const first = ask(a);
        await pass(601_000);
        assert.match(await first, /not sent/);
        assert.equal(calls(), 0);
        assert.deepEqual([await stored(), await store.listSending()], [[], []]);
        slow.mock.restore();
        assert.equal(await ask(a), 'pending', 'its key can be used again');
      },
    });
  });

  test('an accepted request whose answer was cut is not a refusal: it is kept, with its key', async () => {
    const op = silentOperator();
    op.initiate = async () => {
      op.calls++;
      throw new TypeError('terminated'); // what fetch throws when the body stops halfway
    };
    const engine = new Engine({ connectors: [op] });
    const first = await engine.execute('payment', input, { idempotencyKey: 'k' });
    const again = await engine.execute('payment', input, { idempotencyKey: 'k' });
    engine.close();
    assert.deepEqual([first.transaction.status, again.replayed, op.calls], ['pending', true, 1]);
  });

  test('a doubled full refund gets 409 while the first one is sent, not "already fully refunded"', async () => {
    let answer = (_: ConnectorResult) => {};
    const op: Connector = { ...silentOperator(), supportsRefunds: true, getStatus: async () => accepted() };
    op.initiate = async (r) =>
      r.kind === 'refund' ? new Promise<ConnectorResult>((resolve) => (answer = resolve)) : { operatorReference: 'op-0', status: 'succeeded' };
    const store = new MemoryStore();
    const engine = new Engine({ connectors: [op], store });
    const payment = await engine.create('payment', input);
    // The second request reads the key just before the first one takes it.
    const read = store.getIdempotency.bind(store);
    let first: Promise<unknown> | undefined;
    store.getIdempotency = async (...args) => {
      const before = await read(...args);
      if (!first) {
        first = engine.refund(payment.id, {}, { idempotencyKey: 'r' });
        await new Promise((r) => setImmediate(r));
      }
      return before;
    };
    await assert.rejects(
      () => engine.refund(payment.id, {}, { idempotencyKey: 'r' }),
      (err: ApiError) => err.status === 409,
    );
    await assert.rejects(
      () => engine.refund(payment.id, {}, { idempotencyKey: 'other' }),
      (err: ApiError) => err.status === 400,
    );
    answer({ operatorReference: 'op-2', status: 'succeeded' });
    await first;
    engine.close();
    assert.equal((await engine.listRefunds(payment.id)).length, 1);
  });
});
