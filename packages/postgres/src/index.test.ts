import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, mock, test } from 'node:test';
import { newId, type Transaction, type Transition } from '@nativia/passerelle-core';
import { type AddressInfo, connect, createServer } from 'node:net';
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
    async query(query: string | pg.QueryConfig, given: unknown[] = []) {
      const { text, values = given } = typeof query === 'string' ? { text: query } : query;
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
    assert.equal(locks.length, 3, 'the failure, then the tables in two steps');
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
    assert.deepEqual(released.map((err) => err?.message), [undefined, undefined, 'timeout'], 'the tables, then the first write');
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
  const prefix = `test_${process.pid}_${Date.now()}_`;
  const v0Prefix = `test_v0_${process.pid}_${Date.now()}_`;
  const store = pgUrl ? new PostgresStore({ connection: pgUrl, tablePrefix: prefix }) : (undefined as unknown as PostgresStore);
  const rawPool = pgUrl ? new pg.Pool({ connectionString: pgUrl }) : (undefined as unknown as pg.Pool);

  after(async () => {
    if (!pgUrl) return;
    await store.close();
    for (const p of [prefix, v0Prefix]) {
      await rawPool.query(`DROP TABLE IF EXISTS ${p}transitions, ${p}transactions, ${p}idempotency_keys, ${p}deliveries CASCADE`);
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

  test('queues events with the change of status, and gives each to one server at a time', async () => {
    const other = new PostgresStore({ connection: pgUrl!, tablePrefix: prefix });
    const due = () => rawPool.query(`UPDATE ${prefix}deliveries SET next_at = now() - interval '1 second' WHERE next_at IS NOT NULL`);
    const paid = Array.from({ length: 50 }, () => tx({ status: 'succeeded' }));
    const announce = (t: Transaction) => ({ eventId: `evt_${t.id}`, type: 'payment.succeeded' as const, targets: ['a', 'b'] });
    for (const t of paid) {
      await store.save({ ...t, status: 'pending' });
      const both = await Promise.all([store, other].map((s) => s.saveIfStatus(t, 'pending', line(t, 'pending', 'succeeded'), announce(t))));
      assert.equal(both.filter(Boolean).length, 1);
    }
    assert.deepEqual(await store.takeDeliveries('a', 10), [], 'whoever wrote it sends it first');

    await due();
    const taken = (await Promise.all(Array.from({ length: 12 }, (_, i) => (i % 2 ? store : other).takeDeliveries('a', 5)))).flat();
    taken.push(...(await store.takeDeliveries('a', 50)));
    assert.equal(taken.length, 50);
    assert.equal(new Set(taken.map((d) => d.delivery.eventId)).size, 50, 'none twice');
    const one = taken.find((d) => d.tx!.id === paid[0]!.id)!;
    assert.deepEqual(one, { delivery: { eventId: `evt_${paid[0]!.id}`, target: 'a', transactionId: paid[0]!.id, type: 'payment.succeeded', attempt: 2 }, tx: paid[0] });

    const [given, later, late, ...rest] = taken.map((d) => d.delivery);
    await store.endDelivery(given!, Infinity);
    await store.endDelivery(later!, 60_000.5);
    await store.endDelivery({ ...late!, attempt: 1 }, Infinity); // the end of an old try changes nothing
    await Promise.all(rest.map((d) => store.endDelivery({ ...d, attempt: 1 }, null))); // unless it was accepted
    assert.deepEqual(await store.takeDeliveries('a', 50), []);
    assert.deepEqual([await store.countOtherDeliveries(['a']), await store.countOtherDeliveries(['b']), await store.countOtherDeliveries(['a', 'b'])], [50, 2, 0], 'without the one given up');
    await due();
    assert.deepEqual((await store.takeDeliveries('a', 50)).map((d) => d.delivery.eventId).sort(), [later!.eventId, late!.eventId].sort());
    await rawPool.query(`UPDATE ${prefix}deliveries SET next_at = now() + interval '2 days' WHERE next_at IS NOT NULL`);
    assert.equal((await store.takeDeliveries('a', 50)).length, 2, 'a clock that was wrong does not hold them');
    await other.close();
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

  describe('a database that vanishes without a word', () => {
    // Connections opened before `host` changes go silent. New ones work, or get what `welcome` says.
    let host = 1;
    let welcome: 'works' | 'silence' | 'refusal' | 'pooler' = 'works';
    const { hostname, port } = new URL(pgUrl!);
    const refusal = Buffer.from('E\0\0\0\x18SFATAL\0C53300\0Mfull\0\0', 'latin1');
    const proxy = createServer((near) => {
      const born = welcome === 'silence' ? 0 : host;
      if (welcome === 'refusal') return near.once('data', () => near.end(refusal)).on('error', () => {});
      const pooled = welcome === 'pooler';
      const far = connect(Number(port || 5432), hostname);
      near.on('data', (data) => born === host && far.write(data));
      far.on('data', (data) => {
        // The number of the connection, that a pooler replaces with one of its own.
        const at = data.indexOf(Buffer.from('K\0\0\0\x0c', 'latin1'));
        if (pooled && at >= 0) data.writeUInt32BE(1, at + 5);
        if (born === host) near.write(data);
      });
      for (const [one, other] of [[near, far], [far, near]] as const) one.on('error', () => {}).on('close', () => other.destroy());
    });
    let own: PostgresStore;
    let lock: pg.PoolClient;
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    before(async () => {
      await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve));
      lock = await rawPool.connect();
    });
    beforeEach(() => {
      welcome = 'works';
      const url = new URL(pgUrl!);
      url.host = `127.0.0.1:${(proxy.address() as AddressInfo).port}`;
      own = new PostgresStore({ connection: String(url), tablePrefix: prefix });
      (own as unknown as { watchSilence(url: string, ms: number): void }).watchSilence(String(url), 300);
    });
    afterEach(async () => {
      await lock.query('ROLLBACK'); // after a failure, it would block the next tests
      welcome = 'works';
      mock.restoreAll();
      await own.close();
    });
    after(async () => {
      lock.release();
      proxy.close();
    });

    test('is asked on a new connection: what waited fails, the rest goes on', async () => {
      const t = tx();
      await own.save(t);
      host++;
      await assert.rejects(() => own.get(t.id), /terminated/);
      assert.equal((await own.get(t.id))?.id, t.id, 'on a new connection');
      host++;
      await assert.rejects(() => own.saveSending(tx(), { key: 'silent', fingerprint: 'f' }), /terminated/);
      assert.equal(await own.getIdempotency('acct_default', 'silent'), null);
    });

    test('in the middle of a transaction: it fails and leaves nothing behind', { timeout: 8_000 }, async () => {
      await own.migrate();
      const inside = own as unknown as { atomic(write: (client: pg.PoolClient) => Promise<boolean>): Promise<void> };
      await assert.rejects(
        () =>
          inside.atomic(async (client) => {
            host++;
            await client.query('SELECT 1');
            return true;
          }),
        /terminated/,
      );
      assert.equal(await own.get('pay_1'), null, 'on a new connection');
    });

    test('is asked while a query ends: its connection is kept', async () => {
      const t = tx();
      await own.save(t);
      await lock.query('BEGIN');
      await lock.query(`SELECT 1 FROM ${prefix}transactions WHERE id = $1 FOR UPDATE`, [t.id]);
      const written = own.saveIfStatus({ ...t, status: 'succeeded' }, 'pending');
      const inside = own as unknown as { pool: pg.Pool };
      await wait(100); // the write is waiting
      // The question is answered just after the query ended.
      const ask = mock.method(pg.Client.prototype, 'query', async function (this: { processID: number }) {
        ask.mock.restore();
        await lock.query('COMMIT');
        await written;
        return { rows: [{ me: this.processID, working: [] }] };
      });
      await wait(700);
      assert.equal(await written, true);
      assert.equal(inside.pool.totalCount, 1);
      assert.equal((await own.get(t.id))?.status, 'succeeded');
      assert.equal(inside.pool.totalCount, 1);
    });

    test('and comes back later: what waited fails then, not before', async () => {
      await own.migrate();
      const t = tx();
      await own.save(t);
      host++;
      welcome = 'silence';
      let failed = '';
      const waited = own.get(t.id).catch((err) => (failed = String(err)));
      await wait(1_200);
      assert.equal(failed, '', 'nobody said that the database stopped working on it');
      welcome = 'works';
      await waited;
      assert.match(failed, /terminated/);
      assert.equal((await own.get(t.id))?.id, t.id);
    });

    test('does not keep the store from closing', async () => {
      await own.migrate();
      host++;
      const waited = assert.rejects(() => own.get('pay_1'), /terminated/);
      await wait(20);
      await own.close();
      await waited;
      const { silenceWatch } = own as unknown as { silenceWatch: { _destroyed: boolean } };
      assert.equal(silenceWatch._destroyed, true);
      own = new PostgresStore(pgUrl!); // for afterEach
    });

    for (const how of ['works', 'silence', 'refusal', 'pooler', 'nothing: it cannot even be opened'] as const)
      test(`is not confused with one that takes its time (a new connection meets: ${how})`, async () => {
        if (how === 'pooler') welcome = how; // the store itself goes through it
        await own.migrate();
        const t = tx();
        await own.save(t);
        await lock.query('BEGIN');
        await lock.query(`SELECT 1 FROM ${prefix}transactions WHERE id = $1 FOR UPDATE`, [t.id]);
        const written = own.saveIfStatus({ ...t, status: 'succeeded' }, 'pending');
        await wait(100);
        if (how === 'works' || how === 'silence' || how === 'refusal' || how === 'pooler') welcome = how;
        // E.g. the file of a certificate that is being replaced.
        else mock.method(pg, 'Client', () => assert.fail('ENOENT'));
        await wait(1_200); // four times the limit
        const open = await new Promise<number>((resolve) => proxy.getConnections((_, n) => resolve(n)));
        assert.ok(open <= 2, `${open} connections: the one that waits, and a question`);
        await lock.query('COMMIT');
        assert.equal(await written, true);
      });
  });

  test('connecting has a limit, waiting for a free connection has none, and a dead host is noticed', async () => {
    const own = new PostgresStore(pgUrl!);
    const { options } = (own as unknown as { pool: pg.Pool }).pool;
    await own.close();
    const client = new options.Client!() as unknown as { _connectionTimeoutMillis: number };
    assert.deepEqual([client._connectionTimeoutMillis, options.connectionTimeoutMillis], [30_000, undefined]);
    assert.deepEqual([options.keepAlive, options.keepAliveInitialDelayMillis], [true, 30_000]);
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
