import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, mock, test } from 'node:test';
import {
  ApiError,
  type Connector,
  ConnectorError,
  type ConnectorResult,
  Engine,
  MemoryStore,
  type PasserelleEvent,
  type Store,
  type Transaction,
} from '@nativia/passerelle-core';
import { SqliteStore } from '@nativia/passerelle-core/sqlite';
import pg from 'pg';
import { PostgresStore } from './index.js';

/**
 * ADR 0019: once an operator may have received a request, its transaction is found and followed
 * after a crash, and a retry with the same key never sends a second one. The process is cut just
 * before and just after each of its writes and of its calls to the operator, on every store.
 */

type Kind = 'payment' | 'payout' | 'refund';
type Answer = 'accepted' | 'failed at once' | 'refused' | 'lost' | 'lost, then accepted' | 'unreachable';
interface Play {
  kind: Kind;
  answer: Answer;
  /** Whether the connector can look a request up by our id. */
  lookup: boolean;
  /** How the transaction comes back: a restart, a retry received by another server, or another server that was running all along. */
  back: 'restart' | 'retry' | 'running';
}

const LIVE = process.env.PASSERELLE_TEST_POSTGRES_URL;
const forever = new Promise<never>(() => {});
const START = Date.parse('2026-01-01T00:00:00Z');

/** The operator: outlives every crash. */
function operator(play: Play) {
  const requests = new Map<string, ConnectorResult>();
  const outcome: ConnectorResult = {
    operatorReference: 'op-1',
    status: play.answer === 'failed at once' ? 'failed' : 'succeeded',
    ...(play.answer === 'failed at once' ? { failureCode: 'insufficient_funds' as const } : {}),
  };
  const connector: Connector = {
    name: 'test',
    operator: 'mtn_momo',
    livemode: false,
    currencies: ['XAF'],
    supportsPayouts: true,
    supportsRefunds: true,
    idempotentInitiate: ['lost, then accepted', 'unreachable'].includes(play.answer),
    async initiate(request) {
      if (play.answer === 'unreachable') throw new ConnectorError('connect ECONNREFUSED', true);
      if (play.answer === 'refused') throw new ConnectorError('HTTP 400', false);
      const again = requests.has(request.id);
      requests.set(request.id, outcome);
      if (play.answer === 'lost, then accepted' && !again) throw new ConnectorError('HTTP 503', true, undefined, true);
      if (play.answer === 'lost') throw new ConnectorError('HTTP 503', true, undefined, true);
      return play.answer === 'failed at once' ? outcome : { operatorReference: 'op-1', status: 'pending' };
    },
    async getStatus() {
      return outcome;
    },
    ...(play.lookup ? { findByRequestId: async (r: { id: string }) => requests.get(r.id) ?? null } : {}),
  };
  return { connector, requests, outcome };
}

/** One process: its writes and its operator calls are numbered, and it can die at one of them. */
function processOf(store: Store, connector: Connector, cut?: { at: number; when: 'before' | 'after' }) {
  let steps = 0;
  let dead = false;
  let busy = 0;
  let died = () => {};
  const death = new Promise<'died'>((r) => (died = () => r('died')));
  const run = async <T>(counted: boolean, fn: () => Promise<T>): Promise<T> => {
    if (dead) return forever;
    const last = counted && ++steps === cut?.at;
    if (last) dead = true;
    if (last && cut.when === 'before') {
      died();
      return forever;
    }
    busy++;
    try {
      const value = await fn();
      if (!dead) return value;
    } catch (err) {
      if (!dead) throw err;
    } finally {
      busy--;
    }
    if (last) died();
    return forever;
  };
  const writes = new Set(['save', 'saveIfStatus', 'saveSending', 'touchSending', 'discardSending']);
  const seen = new Proxy(store, {
    get: (target, name: keyof Store) => (...args: never[]) =>
      run(writes.has(name), () => (target[name] as (...a: never[]) => Promise<unknown>).apply(target, args)),
  });
  const events: PasserelleEvent[] = [];
  const engine = new Engine({
    store: seen,
    connectors: [
      {
        ...connector,
        initiate: (r) => run(true, () => connector.initiate(r)),
        getStatus: (r, ref) => run(false, () => connector.getStatus(r, ref)),
        ...(connector.findByRequestId ? { findByRequestId: (r) => run(false, () => connector.findByRequestId!(r)) } : {}),
      },
    ],
  });
  engine.onEvent((e) => events.push(e));
  return { engine, events, death, steps: () => steps, busy: () => busy };
}

const settle = async (...running: { busy(): number }[]) => {
  for (let quiet = 0; quiet < 4; quiet = running.some((p) => p.busy()) ? 0 : quiet + 1) await new Promise((r) => setImmediate(r));
};
const pass = async (ms: number, step: number, ...running: { busy(): number }[]) => {
  for (let t = 0; t < ms; t += step) {
    mock.timers.tick(step);
    await settle(...running);
  }
};

function seedPayment(id: string): Transaction {
  const at = new Date().toISOString();
  return {
    id,
    object: 'payment',
    account_id: 'acct_default',
    amount: 1000,
    currency: 'XAF',
    operator: 'mtn_momo',
    phone: '+237670000000',
    status: 'succeeded',
    failure_code: null,
    failure_message: null,
    reference: null,
    description: null,
    metadata: {},
    operator_reference: 'op-0',
    payment_id: null,
    amount_refunded: 0,
    next_action: null,
    livemode: false,
    created_at: at,
    expires_at: at,
    updated_at: at,
  };
}

let seeds = 0;

/** Plays one crash and checks what is left. Returns whether the process really died. */
async function crash(store: Store, play: Play, cut: { at: number; when: 'before' | 'after' }): Promise<boolean> {
  const label = `${play.kind}, ${play.answer}, ${play.lookup ? 'with' : 'no'} lookup, ${play.back}, cut ${cut.when} step ${cut.at}`;
  const key = `key-${++seeds}`;
  // A new clock for each play: the timers of a dead process must die with it.
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: START + seeds * 3_600_000 });
  const payment = seedPayment(`pay_00seed${seeds}`);
  await store.save(payment);
  const op = operator(play);
  const ask = (e: Engine) =>
    play.kind === 'refund'
      ? e.refund(payment.id, { amount: 600 }, { idempotencyKey: key })
      : e.execute(play.kind, { amount: 1000, currency: 'XAF', phone: '+237670000000' }, { idempotencyKey: key });
  const answer = (e: Engine) =>
    ask(e).then(
      (r) => r.transaction,
      (err) => (err instanceof ApiError ? err.status : Promise.reject(err)),
    );

  const answering = async (p: ReturnType<typeof processOf>) => {
    let got: Transaction | number | undefined;
    void answer(p.engine).then((g) => (got = g));
    await settle(p);
    while (got === undefined) await pass(500, 500, p);
    return got;
  };

  const next = processOf(store, op.connector);
  if (play.back === 'running') await next.engine.resume();
  const first = processOf(store, op.connector, cut);
  const refusing = play.answer === 'refused' || play.answer === 'unreachable';
  let end: 'died' | 'answered' | undefined;
  void Promise.race([first.death, answer(first.engine).then(() => settle(first)).then(() => 'answered' as const)]).then((e) => (end = e));
  await settle(first);
  while (!end) await pass(500, 500, first, next); // the delay between two attempts
  first.engine.close();
  const left = async () => {
    const lists = await Promise.all([store.list('acct_default', 'payment', 20), store.list('acct_default', 'payout', 20), store.listRefunds(payment.id)]);
    const fresh = lists.flat().filter((t) => !t.id.startsWith('pay_00seed') && !known.has(t.id));
    for (const t of fresh) {
      known.add(t.id);
      // Closed for good, so that the next plays do not follow it as well.
      if (t.status === 'pending' || t.status === 'unconfirmed') await store.saveIfStatus({ ...t, status: 'succeeded' }, t.status);
    }
    return fresh;
  };
  if (end === 'answered') {
    next.engine.close();
    await left();
    return false;
  }

  if (play.back !== 'retry') {
    // Alone: the merchant does not ask again until the end.
    if (play.back === 'restart') await next.engine.resume();
    await pass(900_000, 30_000, next);
    for (const id of op.requests.keys()) {
      const found = await store.get(id);
      assert.ok(found, `${label}: found without a retry`);
      if (play.lookup) assert.equal(found.status, op.outcome.status, `${label}: settled without a retry`);
    }
  } else {
    await pass(5_000, 5_000, next);
    const early = await answering(next);
    if (typeof early === 'number') assert.ok(early === 409 || (early === 502 && refusing), `${label}: early retry got ${early}`);
    await pass(30_000, 5_000, next);
  }
  const late = await answering(next);
  if (typeof late === 'number') assert.ok(late === 502 && refusing, `${label}: late retry got ${late}`);
  await pass(900_000, 30_000, next);
  next.engine.close();

  const all = await left();
  assert.deepEqual(await store.listSending(), [], `${label}: nothing stays hidden`);
  assert.ok(op.requests.size <= 1, `${label}: ${op.requests.size} requests received`);
  assert.ok(all.length <= 1, `${label}: ${all.length} transactions`);
  for (const id of op.requests.keys()) assert.equal(all[0]?.id, id, `${label}: the request the operator has is found`);
  const [tx] = all;
  if (typeof late === 'object') assert.equal(late.id, tx?.id, `${label}: the retry gets this transaction`);
  if (op.requests.size) {
    if (play.lookup) assert.equal(tx!.status, op.outcome.status, `${label}: says what the operator says`);
    else assert.ok([op.outcome.status, 'unconfirmed'].includes(tx!.status), `${label}: ${tx!.status}, never a guess`);
  } else if (tx) assert.notEqual(tx.status, 'succeeded', label);
  if (tx) {
    const history = await store.listTransitions(tx.id);
    assert.equal(history.filter((h) => h.from === null).length, 1, `${label}: created once`);
    assert.ok(history.filter((h) => ['succeeded', 'failed'].includes(h.to)).length <= 1, `${label}: ends once`);
    const finals = next.events.filter((e) => e.data.id === tx.id && /succeeded|failed/.test(e.type));
    assert.ok(finals.length <= 1, `${label}: ${finals.length} final events`);
  }
  const held = play.kind === 'refund' && tx && tx.status !== 'failed' ? 600 : 0;
  assert.equal((await store.get(payment.id))!.amount_refunded, held, `${label}: amount held on the payment`);
  return true;
}
const known = new Set<string>();

const dir = mkdtempSync(join(tmpdir(), 'passerelle-crash-'));
const prefix = `crash_${process.pid}_${Date.now()}_`;
// No idle timer in the pool: it would mix with the simulated clock.
const pool = LIVE ? new pg.Pool({ connectionString: LIVE, idleTimeoutMillis: 0 }) : undefined;
const sqlite = new SqliteStore(join(dir, 'crash.db'));
after(async () => {
  mock.timers.reset();
  sqlite.close();
  rmSync(dir, { recursive: true, force: true });
  await pool?.query(`DROP TABLE IF EXISTS ${prefix}transitions, ${prefix}transactions, ${prefix}idempotency_keys, ${prefix}deliveries CASCADE`);
  await pool?.query(`DROP FUNCTION IF EXISTS ${prefix}transitions_append_only() CASCADE`);
  await pool?.end();
});

const stores: [string, Store | undefined][] = [
  ['MemoryStore', new MemoryStore()],
  ['SqliteStore', sqlite],
  ['PostgresStore', pool && new PostgresStore({ connection: pool, tablePrefix: prefix })],
];

for (const [name, store] of stores) {
  describe(`a crash while the operator is called (${name})`, { skip: !store }, () => {
    for (const kind of ['payment', 'payout', 'refund'] as const)
      test(`${kind}: found and followed, and sent once`, async () => {
        let cuts = 0;
        for (const answer of ['accepted', 'failed at once', 'refused', 'lost', 'lost, then accepted', 'unreachable'] as const)
          for (const lookup of [true, false])
            for (const back of ['restart', 'retry', 'running'] as const)
              for (const when of ['before', 'after'] as const)
                for (let at = 1; await crash(store!, { kind, answer, lookup, back }, { at, when }); at++) cuts++;
        assert.equal(cuts, 324, 'steps where a process can die: a new one must be played too');
      });
  });
}

test('a real process killed while it waits for the operator', async () => {
  mock.timers.reset();
  const file = join(dir, 'killed.db');
  const child = spawn(
    process.execPath,
    [
      '--no-warnings',
      '--input-type=module',
      '-e',
      `import { Engine } from '@nativia/passerelle-core';
       import { SqliteStore } from '@nativia/passerelle-core/sqlite';
       const connector = {
         name: 'test', operator: 'mtn_momo', livemode: false, currencies: ['XAF'], supportsPayouts: false,
         initiate: (r) => new Promise(() => { console.log(r.id); setInterval(() => {}, 1000); }),
       };
       const engine = new Engine({ connectors: [connector], store: new SqliteStore(process.argv[1]) });
       await engine.create('payment', { amount: 1000, currency: 'XAF', phone: '+237670000000' }, { idempotencyKey: 'order-42' });`,
      file,
    ],
    { cwd: import.meta.dirname, stdio: ['ignore', 'pipe', 'inherit'] },
  );
  const [line] = await once(child.stdout!, 'data');
  child.kill('SIGKILL');
  await once(child, 'exit');

  const store = new SqliteStore(file);
  mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: Date.now() });
  const op = operator({ kind: 'payment', answer: 'accepted', lookup: false, back: 'retry' });
  const engine = new Engine({ store, connectors: [op.connector] });
  const ask = () => engine.execute('payment', { amount: 1000, currency: 'XAF', phone: '+237670000000' }, { idempotencyKey: 'order-42' });
  await assert.rejects(ask, (err: ApiError) => err.status === 409, 'its sender may still be alive');
  mock.timers.tick(30_000);
  await settle();
  const again = await ask();
  engine.close();
  store.close();
  assert.equal(again.transaction.id, String(line).trim());
  assert.equal(again.replayed, true);
  assert.equal(op.requests.size, 0, 'not sent a second time');
});
