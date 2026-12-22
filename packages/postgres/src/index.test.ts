import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';
import { newId, type Transaction, type Transition } from '@nativia/passerelle-core';
import pg from 'pg';
import { PostgresStore } from './index.js';

function tx(over: Partial<Transaction> = {}): Transaction {
  const now = new Date().toISOString();
  return {
    id: newId('pay'),
    object: 'payment',
    account_id: 'acct_default',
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

function line(t: Transaction, from: Transition['from'], to: Transition['to']): Transition {
  return {
    id: newId('tr'),
    object: 'transition',
    transaction_id: t.id,
    account_id: t.account_id,
    from,
    to,
    source: 'operator',
    failure_code: null,
    created_at: new Date().toISOString(),
  };
}

interface QueryCall {
  text: string;
  values: unknown[];
}

function fakePool(handler: (text: string, values: unknown[]) => { rows: unknown[]; rowCount: number | null }) {
  const calls: QueryCall[] = [];
  const released: (Error | undefined)[] = [];
  let ended = false;
  const client = {
    async query(text: string, values: unknown[] = []) {
      calls.push({ text, values });
      return handler(text, values);
    },
    on() {},
    off() {},
    release(err?: Error) {
      released.push(err);
    },
  };
  const pool = {
    async connect() {
      return client;
    },
    async query(text: string, values: unknown[] = []) {
      calls.push({ text, values });
      return handler(text, values);
    },
    async end() {
      ended = true;
    },
  };
  return { pool: pool as unknown as pg.Pool, calls, released, isEnded: () => ended };
}

describe('PostgresStore (unit)', () => {
  test('rejects invalid tablePrefix', () => {
    const { pool } = fakePool(() => ({ rows: [], rowCount: 0 }));
    assert.throws(() => new PostgresStore({ connection: pool, tablePrefix: 'BadPrefix_' }), /tablePrefix/);
    assert.throws(() => new PostgresStore({ connection: pool, tablePrefix: '1bad_' }), /tablePrefix/);
    assert.throws(() => new PostgresStore({ connection: pool, tablePrefix: 'a-b_' }), /tablePrefix/);
    assert.doesNotThrow(() => new PostgresStore({ connection: pool, tablePrefix: 'app_v2_' }));
  });

  test('does not close a caller-owned pool', async () => {
    const { pool, isEnded } = fakePool(() => ({ rows: [], rowCount: 0 }));
    const store = new PostgresStore({ connection: pool });
    await store.close();
    assert.equal(isEnded(), false);
  });

  test('migrate runs once under an advisory lock and retries after failure', async () => {
    let failOnce = true;
    const { pool, calls } = fakePool((text) => {
      if (failOnce && text.includes('CREATE TABLE')) {
        failOnce = false;
        throw new Error('connection lost');
      }
      return { rows: [], rowCount: 0 };
    });
    const store = new PostgresStore({ connection: pool, tablePrefix: 'test_' });
    await assert.rejects(() => store.migrate(), /connection lost/);
    await Promise.all([store.migrate(), store.migrate()]);
    const locks = calls.filter((c) => c.text.includes('pg_advisory_xact_lock'));
    assert.equal(locks.length, 2);
    assert.deepEqual(locks[0]!.values, ['test_transactions']);
  });

  test('a connection that cannot roll back is not used again', async () => {
    let broken = false;
    const { pool, released } = fakePool((text) => {
      if (text.includes("'sending'")) broken = true;
      if (broken) throw new Error('timeout');
      return { rows: [], rowCount: 1 };
    });
    const store = new PostgresStore({ connection: pool });
    await assert.rejects(() => store.saveSending(tx()), /timeout/);
    assert.deepEqual(released.map((err) => err?.message), [undefined, 'timeout'], 'the tables, then the first write');
  });

  test('save, saveIfStatus, list, listOpen, listTransitions, and idempotency send expected queries', async () => {
    const t = tx();
    const tr = line(t, null, 'pending');
    const { pool, calls } = fakePool((text) => {
      if (text.includes('SELECT count(*)::int AS n')) return { rows: [{ n: 1 }], rowCount: 1 };
      if (text.includes('FROM p_transactions WHERE id = $1')) {
        const { account_id: _, payment_id: _p, amount_refunded: _a, ...legacy } = t;
        return { rows: [{ data: legacy }], rowCount: 1 };
      }
      if (text.includes('FROM p_transitions')) return { rows: [{ data: tr }], rowCount: 1 };
      if (text.includes('FROM p_idempotency_keys')) return { rows: [{ fingerprint: 'fp', transaction_id: t.id }], rowCount: 1 };
      return { rows: [], rowCount: 1 };
    });

    const store = new PostgresStore({ connection: pool, tablePrefix: 'p_' });
    await store.save(t, tr);
    assert.equal(await store.saveIfStatus({ ...t, status: 'succeeded' }, 'pending', line(t, 'pending', 'succeeded')), true);

    const got = await store.get(t.id);
    assert.equal(got?.account_id, 'acct_default');
    assert.equal(got?.payment_id, null);
    assert.equal(got?.amount_refunded, 0);

    await store.list('acct_a', 'payment', 10);
    await store.listOpen();
    const transitions = await store.listTransitions(t.id);
    assert.deepEqual(transitions, [tr]);

    assert.equal(await store.saveSending(t, { key: 'k1', fingerprint: 'fp' }), 'saved');
    assert.deepEqual(
      calls.slice(-5).map((c) => c.text.trim().split(' ')[0]),
      ['BEGIN', 'SET', 'INSERT', 'INSERT', 'COMMIT'],
    );
    assert.match(calls.at(-4)!.text, /idle_in_transaction_session_timeout/);
    assert.deepEqual(await store.getIdempotency('acct_a', 'k1'), { fingerprint: 'fp', transactionId: t.id });
    assert.equal(await store.touchSending(t.id, t.updated_at), true);
    await store.listSending();
    await store.listRefunds(t.id);

    assert.ok(calls.some((c) => c.text.includes('WITH saved AS') && c.text.includes('INSERT INTO p_transitions')));
    assert.ok(calls.some((c) => c.text.includes('WITH updated AS') && c.text.includes('INSERT INTO p_transitions')));
    assert.ok(calls.some((c) => c.text.includes('WHERE account_id = $1 AND object = $2') && c.values[0] === 'acct_a'));
    assert.ok(calls.some((c) => c.text.includes("status IN ('pending', 'unconfirmed')")));
    assert.ok(calls.some((c) => c.text.includes('ON CONFLICT (account_id, key) DO NOTHING')));
  });
});

const pgUrl = process.env.PASSERELLE_TEST_POSTGRES_URL;

describe('PostgresStore (live PostgreSQL contract)', { skip: !pgUrl }, () => {
  const prefix = `test_${Date.now()}_`;
  const v0Prefix = `test_v0_${Date.now()}_`;
  const store = pgUrl ? new PostgresStore({ connection: pgUrl, tablePrefix: prefix }) : (undefined as unknown as PostgresStore);
  const rawPool = pgUrl ? new pg.Pool({ connectionString: pgUrl }) : (undefined as unknown as pg.Pool);

  after(async () => {
    if (!pgUrl) return;
    await store.close();
    for (const p of [prefix, v0Prefix]) {
      await rawPool.query(`DROP TABLE IF EXISTS ${p}transitions, ${p}transactions, ${p}idempotency_keys CASCADE`);
      await rawPool.query(`DROP FUNCTION IF EXISTS ${p}transitions_append_only() CASCADE`);
    }
    await rawPool.end();
  });

  test('passes the full Store contract against PostgreSQL', async () => {
    const t = tx();
    await store.save(t, line(t, null, 'pending'));
    const got = await store.get(t.id);
    assert.deepEqual(got, t);
    got!.metadata.order = 'mutated';
    assert.equal((await store.get(t.id))!.metadata.order, '1042');

    assert.equal(await store.saveIfStatus({ ...t, status: 'unconfirmed' }, 'pending', line(t, 'pending', 'unconfirmed')), true);
    assert.equal(await store.saveIfStatus({ ...t, status: 'failed' }, 'pending', line(t, 'pending', 'failed')), false);
    assert.equal(await store.saveIfStatus({ ...t, status: 'succeeded' }, 'unconfirmed', line(t, 'unconfirmed', 'succeeded')), true);
    assert.deepEqual(
      (await store.listTransitions(t.id)).map((x) => `${x.from}>${x.to}`),
      ['null>pending', 'pending>unconfirmed', 'unconfirmed>succeeded'],
    );

    const sent = tx();
    const claim = { key: 'k1', fingerprint: 'f1' };
    assert.equal(await store.saveSending(sent, claim), 'saved');
    assert.equal(await store.saveSending(tx(), claim), 'key_used');
    assert.equal(await store.saveSending(tx({ account_id: 'acct_other' }), claim), 'saved');
    assert.deepEqual(await store.getIdempotency('acct_default', 'k1'), { fingerprint: 'f1', transactionId: sent.id });
    assert.deepEqual(await store.listSending(sent.id), [sent]);
    assert.equal((await store.listSending()).length, 2);
    assert.equal(await store.get(sent.id), null, 'hidden until the operator answers');
    assert.ok(!(await store.list('acct_default', 'payment', 100)).some((x) => x.id === sent.id));
    assert.ok(!(await store.listOpen()).some((x) => x.id === sent.id));
    assert.equal(await store.touchSending(sent.id, '2027-01-01T00:00:00.000Z'), true);
    assert.equal((await store.listSending(sent.id))[0]!.updated_at, '2027-01-01T00:00:00.000Z');
    assert.equal(await store.discardSending(sent, 'k1'), true);
    assert.equal(await store.getIdempotency('acct_default', 'k1'), null);
    assert.equal(await store.saveSending(sent, claim), 'saved');
    assert.equal(await store.saveIfStatus(sent, 'sending', line(sent, null, 'pending')), true);
    assert.equal(await store.saveIfStatus(sent, 'sending'), false);
    assert.equal(await store.touchSending(sent.id, sent.updated_at), false);
    assert.equal(await store.discardSending(sent, 'k1'), false, 'a visible transaction is never deleted');
    assert.ok(await store.getIdempotency('acct_default', 'k1'), 'nor its key');
    assert.deepEqual(await store.get(sent.id), sent);
  });

  test('concurrent refunds never hold more than was paid, and give everything back when they fail', async () => {
    const payment = tx({ status: 'succeeded', amount: 1000 });
    await store.save(payment);
    const refunds = Array.from({ length: 30 }, () => tx({ id: newId('re'), object: 'refund', payment_id: payment.id, amount: 100 }));
    const outcomes = await Promise.all(refunds.map((r) => store.saveSending(r, { key: r.id, fingerprint: 'f' })));
    const saved = refunds.filter((_, i) => outcomes[i] === 'saved');
    assert.equal(saved.length, 10);
    assert.equal((await store.get(payment.id))!.amount_refunded, 1000);
    const freed = await Promise.all(refunds.map((r) => store.getIdempotency('acct_default', r.id)));
    assert.equal(freed.filter(Boolean).length, 10, 'a refund that was not saved leaves its key free');
    assert.deepEqual(await store.listRefunds(payment.id), []);
    await Promise.all(
      saved.map(async (r, i) => {
        if (i % 2) return store.discardSending(r, r.id);
        await store.saveIfStatus(r, 'sending', line(r, null, 'pending'));
        return store.saveIfStatus({ ...r, status: 'failed' }, 'pending', line(r, 'pending', 'failed'));
      }),
    );
    assert.equal((await store.get(payment.id))!.amount_refunded, 0);
    assert.equal((await store.listRefunds(payment.id)).length, 5);
  });

  test('lists by account/kind/limit, lists open transactions, and lists refunds newest first', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) {
      const p = tx({ id: `pay_${String(i).padStart(26, '0')}`, account_id: 'acct_list_test', status: 'succeeded' });
      ids.push(p.id);
      await store.save(p);
    }
    await store.save(tx({ id: 'po_00000000000000000000000001', account_id: 'acct_list_test', object: 'payout', status: 'succeeded' }));
    await store.save(tx({ id: 'pay_other_00000000000000000001', account_id: 'acct_other_list', status: 'succeeded' }));

    const listed = await store.list('acct_list_test', 'payment', 3);
    assert.deepEqual(
      listed.map((x) => x.id),
      ids.slice(2).reverse(),
    );
    assert.equal((await store.list('acct_other_list', 'payment', 10)).length, 1);
    assert.equal((await store.list('acct_list_test', 'payout', 10)).length, 1);

    const openA = tx({ status: 'pending' });
    const openB = tx({ status: 'unconfirmed' });
    await store.save(openA);
    await store.save(openB);
    await store.save(tx({ status: 'expired' }));
    const openIds = (await store.listOpen()).map((x) => x.id);
    assert.ok(openIds.includes(openA.id));
    assert.ok(openIds.includes(openB.id));

    const parent = ids[0]!;
    const r1 = tx({ id: 're_00000000000000000000000001', object: 'refund', payment_id: parent, status: 'succeeded' });
    const r2 = tx({ id: 're_00000000000000000000000002', object: 'refund', payment_id: parent, status: 'succeeded' });
    await store.save(r1);
    await store.save(r2);
    await store.save(tx({ id: 're_00000000000000000000000003', object: 'refund', payment_id: ids[1]!, status: 'succeeded' }));
    assert.deepEqual(
      (await store.listRefunds(parent)).map((x) => x.id),
      [r2.id, r1.id],
    );
  });

  test('transitions cannot be updated or deleted, even with SQL', async () => {
    const t = tx();
    await store.save(t, line(t, null, 'pending'));
    await assert.rejects(() => rawPool.query(`UPDATE ${prefix}transitions SET data = '{}'::jsonb`), /transitions are append only/);
    await assert.rejects(() => rawPool.query(`DELETE FROM ${prefix}transitions`), /transitions are append only/);
  });

  test('migrates a v0 schema without account_id or transitions', async () => {
    await rawPool.query(`
      CREATE TABLE ${v0Prefix}transactions (
        id text PRIMARY KEY,
        object text NOT NULL,
        status text NOT NULL,
        payment_id text,
        data jsonb NOT NULL
      );
      CREATE TABLE ${v0Prefix}idempotency_keys (
        key text PRIMARY KEY,
        fingerprint text NOT NULL,
        transaction_id text NOT NULL
      );
    `);
    const { account_id: _, ...v0 } = tx();
    await rawPool.query(`INSERT INTO ${v0Prefix}transactions VALUES ($1, $2, $3, $4, $5)`, [
      v0.id,
      'payment',
      'pending',
      null,
      JSON.stringify(v0),
    ]);
    await rawPool.query(`INSERT INTO ${v0Prefix}idempotency_keys VALUES ($1, $2, $3)`, ['CMD-V0', 'fp-v0', v0.id]);

    const migrated = new PostgresStore({ connection: pgUrl!, tablePrefix: v0Prefix });
    await migrated.migrate();
    assert.equal((await migrated.get(v0.id))?.account_id, 'acct_default');
    assert.deepEqual(
      (await migrated.list('acct_default', 'payment', 10)).map((x) => x.id),
      [v0.id],
    );
    assert.deepEqual(await migrated.getIdempotency('acct_default', 'CMD-V0'), { fingerprint: 'fp-v0', transactionId: v0.id });
    assert.equal((await migrated.listOpen()).length, 1);
    await migrated.close();
  });

  test('a connection that breaks while idle does not stop the process', async () => {
    const own = new PostgresStore({ connection: pgUrl!, tablePrefix: prefix });
    await own.listOpen();
    const idle = "SELECT pg_terminate_backend(pid) AS gone FROM pg_stat_activity WHERE datname = current_database() AND state = 'idle' AND query LIKE $1";
    const r = await rawPool.query(idle, [`%${prefix}transactions%`]);
    assert.ok(r.rowCount, 'a connection was cut');
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.ok(Array.isArray(await own.listOpen()));
    await own.close();
  });

  test('a connection that breaks in the first write leaves nothing behind, in the database or in the pool', async () => {
    const pool = new pg.Pool({ connectionString: pgUrl!, max: 1 });
    const own = new PostgresStore({ connection: pool, tablePrefix: prefix });
    await own.migrate();
    const connect = pool.connect.bind(pool) as () => Promise<pg.PoolClient>;
    pool.connect = (async () => {
      const client = await connect();
      const query = client.query.bind(client) as (...a: unknown[]) => Promise<unknown>;
      const { rows } = (await query('SELECT pg_backend_pid() AS pid')) as { rows: { pid: number }[] };
      client.query = (async (...args: unknown[]) => {
        const result = await query(...args);
        if (String(args[0]).includes('idempotency_keys')) {
          await rawPool.query('SELECT pg_terminate_backend($1)', [rows[0]!.pid]);
          await new Promise((resolve) => setTimeout(resolve, 50)); // cut between two statements
        }
        return result;
      }) as typeof client.query;
      return client;
    }) as typeof pool.connect;
    const t = tx();
    await assert.rejects(() => own.saveSending(t, { key: 'cut', fingerprint: 'f' }));
    pool.connect = connect as typeof pool.connect;
    assert.equal(await store.getIdempotency('acct_default', 'cut'), null);
    assert.deepEqual(await store.listSending(t.id), []);
    assert.equal(await own.saveSending(t, { key: 'cut', fingerprint: 'f' }), 'saved', 'on a new connection');
    assert.equal(await own.discardSending(t, 'cut'), true);

    // An error that keeps the connection open: the next user of the pool must not land in its transaction.
    await own.save(t);
    await assert.rejects(() => own.saveSending(t, { key: 'double', fingerprint: 'f' }), /duplicate key/);
    assert.equal(await own.getIdempotency('acct_default', 'double'), null);
    await pool.end();
  });

  test('two requests with one key: a database that isolates more by default does not turn the second into an error', async () => {
    const pool = new pg.Pool({ connectionString: pgUrl!, options: '-c default_transaction_isolation=serializable' });
    const own = new PostgresStore({ connection: pool, tablePrefix: prefix });
    await own.migrate();
    for (let i = 0; i < 10; i++) {
      const key = { key: `strict-${i}`, fingerprint: 'f' };
      const got = await Promise.all([own.saveSending(tx(), key), own.saveSending(tx(), key)]);
      assert.deepEqual(got.sort(), ['key_used', 'saved']);
    }
    await pool.end();
  });

  test('concurrent stores: one reservation, one final status', async () => {
    const a = new PostgresStore({ connection: pgUrl!, tablePrefix: prefix });
    const b = new PostgresStore({ connection: pgUrl!, tablePrefix: prefix });
    const t = tx();
    await a.save(t);
    const claim = { key: 'concurrent-key', fingerprint: 'f' };
    const reserved = await Promise.all([a.saveSending(tx(), claim), b.saveSending(tx(), claim)]);
    assert.deepEqual(reserved.sort(), ['key_used', 'saved']);
    const moved = await Promise.all([
      a.saveIfStatus({ ...t, status: 'succeeded' }, 'pending'),
      b.saveIfStatus({ ...t, status: 'failed' }, 'pending'),
    ]);
    assert.equal(moved.filter(Boolean).length, 1);
    await a.close();
    await b.close();
  });
});
