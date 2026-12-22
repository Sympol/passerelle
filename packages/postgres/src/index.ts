import {
  type Announcement,
  DEFAULT_ACCOUNT,
  DELIVERY_LEASE_MS,
  DELIVERY_TOO_FAR_MS,
  type Delivery,
  givesBack,
  type IdempotencyClaim,
  type SendingOutcome,
  type Store,
  type Transaction,
  type TransactionStatus,
  type Transition,
} from '@nativia/passerelle-core';
import pg from 'pg';

export interface PostgresStoreOptions {
  /** A `postgres://` URL, or your own `pg.Pool` (the store then leaves it open on `close()`). */
  connection: string | pg.Pool;
  /** Prefix of the tables, to share a database with your app. Default `passerelle_`. */
  tablePrefix?: string;
  /** Pool size when the store creates the pool. Default 10. */
  max?: number;
}

/**
 * Storage in PostgreSQL, for several Passerelle servers behind a load balancer.
 *
 * Each method is one atomic statement or one database transaction, so two servers handling the
 * same webhook or the same retried request still charge and refund once, and never emit two final
 * events. The tables are created on first use, under an advisory lock so that servers starting
 * together do not race.
 */
export class PostgresStore implements Store {
  private readonly pool: pg.Pool;
  private readonly ownsPool: boolean;
  private readonly tx: string;
  private readonly keys: string;
  private readonly transitions: string;
  private readonly deliveries: string;
  private ready: Promise<void> | undefined;
  /** The connections in use, and since when. */
  private readonly inUse = new Map<pg.PoolClient, number>();
  private silenceWatch: NodeJS.Timeout | undefined;

  constructor(options: PostgresStoreOptions | string) {
    const o = typeof options === 'string' ? { connection: options } : options;
    const prefix = o.tablePrefix ?? 'passerelle_';
    if (!/^[a-z_][a-z0-9_]*$/.test(prefix)) throw new Error(`tablePrefix must be lowercase letters, digits and _: ${prefix}`);
    this.tx = `${prefix}transactions`;
    this.keys = `${prefix}idempotency_keys`;
    this.transitions = `${prefix}transitions`;
    this.deliveries = `${prefix}deliveries`;
    if (typeof o.connection === 'string') {
      const keep = { keepAlive: true, keepAliveInitialDelayMillis: 30_000 }; // the default is 2 hours
      this.pool = new pg.Pool({ connectionString: o.connection, max: o.max ?? 10, ...keep, Client });
      // The pool replaces a connection that breaks while idle. Without a listener, it would stop the process.
      this.pool.on('error', () => {});
      this.pool.on('acquire', (client) => this.inUse.set(client, performance.now()));
      this.pool.on('release', (_err, client) => this.inUse.delete(client));
      this.watchSilence(o.connection);
      this.ownsPool = true;
    } else {
      this.pool = o.connection;
      this.ownsPool = false;
    }
  }

  /**
   * A database host that vanishes without closing its connections gives no error: a query would
   * wait for ever, and what it was doing would never go on. So when connections have been in use
   * for a while, asks the database on a new one which it still works for, and closes the others:
   * their queries fail. One that waits for a lock, or reads a large table, is left alone. So are
   * all of them while the database does not answer: it will be asked again.
   */
  private watchSilence(connectionString: string, silentMs = 30_000) {
    clearInterval(this.silenceWatch);
    this.silenceWatch = setInterval(async () => {
      const now = performance.now();
      const waiting = [...this.inUse].filter(([, since]) => now - since >= silentMs);
      if (!waiting.length) return;
      const working = await stillWorking(connectionString, waiting.map(([client]) => processId(client)), silentMs / 6);
      for (const [client, since] of waiting)
        if (working && !working.includes(processId(client)) && this.inUse.get(client) === since) void client.end();
    }, silentMs / 2);
    this.silenceWatch.unref();
  }

  /** Creates or upgrades the tables if needed. Called before the first query; call it yourself to fail fast at startup. */
  migrate(): Promise<void> {
    this.ready ??= this.createTables().catch((err) => {
      this.ready = undefined;
      throw err;
    });
    return this.ready;
  }

  /** Runs `write` in one database transaction, kept only if it returns `true`. */
  private async atomic(write: (client: pg.PoolClient) => Promise<boolean>): Promise<void> {
    const client = await this.pool.connect();
    let broken: Error | undefined;
    const onError = (err: Error) => {
      broken = err;
    };
    client.on('error', onError);
    try {
      await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
      // If this server vanishes halfway, the database must not keep its locks for hours.
      await client.query("SET LOCAL idle_in_transaction_session_timeout = '10s'");
      await client.query((await write(client)) ? 'COMMIT' : 'ROLLBACK');
    } catch (err) {
      await client.query('ROLLBACK').catch(onError);
      throw err;
    } finally {
      client.off('error', onError);
      client.release(broken); // a broken connection leaves the pool
    }
  }

  private async createTables() {
    const create = (sql: string) =>
      this.atomic(async (client) => {
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [this.tx]);
        await client.query(sql);
        return true;
      });
    await create(`
        CREATE TABLE IF NOT EXISTS ${this.tx} (
          id text PRIMARY KEY,
          object text NOT NULL,
          status text NOT NULL,
          account_id text NOT NULL DEFAULT '${DEFAULT_ACCOUNT}',
          payment_id text,
          data jsonb NOT NULL
        );
        ALTER TABLE ${this.tx} ADD COLUMN IF NOT EXISTS account_id text NOT NULL DEFAULT '${DEFAULT_ACCOUNT}';
        UPDATE ${this.tx} SET data = jsonb_set(data, '{account_id}', to_jsonb(account_id)) WHERE data->>'account_id' IS NULL;
        DROP INDEX IF EXISTS ${this.tx}_object_id;
        DROP INDEX IF EXISTS ${this.tx}_pending;
        CREATE INDEX IF NOT EXISTS ${this.tx}_account_object_id ON ${this.tx} (account_id, object, id DESC);
        CREATE INDEX IF NOT EXISTS ${this.tx}_open ON ${this.tx} (status) WHERE status IN ('pending', 'unconfirmed');
        CREATE INDEX IF NOT EXISTS ${this.tx}_refunds ON ${this.tx} (payment_id, id DESC) WHERE object = 'refund';

        CREATE TABLE IF NOT EXISTS ${this.keys} (
          account_id text NOT NULL DEFAULT '${DEFAULT_ACCOUNT}',
          key text NOT NULL,
          fingerprint text NOT NULL,
          transaction_id text NOT NULL,
          PRIMARY KEY (account_id, key)
        );
        DO $$
        BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = current_schema() AND table_name = '${this.keys}' AND column_name = 'account_id'
          ) THEN
            ALTER TABLE ${this.keys} ADD COLUMN account_id text NOT NULL DEFAULT '${DEFAULT_ACCOUNT}';
            ALTER TABLE ${this.keys} DROP CONSTRAINT IF EXISTS ${this.keys}_pkey;
            ALTER TABLE ${this.keys} ADD PRIMARY KEY (account_id, key);
          END IF;
        END $$;

        CREATE TABLE IF NOT EXISTS ${this.transitions} (
          seq bigserial PRIMARY KEY,
          id text NOT NULL UNIQUE,
          transaction_id text NOT NULL,
          data jsonb NOT NULL
        );
        CREATE INDEX IF NOT EXISTS ${this.transitions}_transaction ON ${this.transitions} (transaction_id, seq);
        CREATE OR REPLACE FUNCTION ${this.transitions}_append_only() RETURNS trigger AS $$
        BEGIN
          RAISE EXCEPTION 'transitions are append only';
        END;
        $$ LANGUAGE plpgsql;
        DROP TRIGGER IF EXISTS ${this.transitions}_no_update ON ${this.transitions};
        CREATE TRIGGER ${this.transitions}_no_update BEFORE UPDATE ON ${this.transitions}
          FOR EACH ROW EXECUTE FUNCTION ${this.transitions}_append_only();
        DROP TRIGGER IF EXISTS ${this.transitions}_no_delete ON ${this.transitions};
        CREATE TRIGGER ${this.transitions}_no_delete BEFORE DELETE ON ${this.transitions}
          FOR EACH ROW EXECUTE FUNCTION ${this.transitions}_append_only();
      `);
    // Apart from the others: holding both locks could deadlock with a running server, which takes them the other way round.
    await create(`
        CREATE TABLE IF NOT EXISTS ${this.deliveries} (
          event_id text NOT NULL,
          target text NOT NULL,
          transaction_id text NOT NULL,
          type text NOT NULL,
          attempt int NOT NULL,
          next_at timestamptz,
          PRIMARY KEY (event_id, target)
        );
        CREATE INDEX IF NOT EXISTS ${this.deliveries}_due ON ${this.deliveries} (target, next_at) WHERE next_at IS NOT NULL;
      `);
  }

  private async query<R extends pg.QueryResultRow>(text: string, values: unknown[]) {
    await this.migrate();
    return this.pool.query<R>(text, values);
  }

  async save(t: Transaction, transition?: Transition) {
    const json = JSON.stringify(t);
    if (!transition) {
      await this.query(
        `INSERT INTO ${this.tx} (id, object, status, account_id, payment_id, data) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO UPDATE SET object = excluded.object, status = excluded.status,
           account_id = excluded.account_id, payment_id = excluded.payment_id, data = excluded.data`,
        [t.id, t.object, t.status, t.account_id, t.payment_id, json],
      );
      return;
    }
    await this.query(
      `WITH saved AS (
         INSERT INTO ${this.tx} (id, object, status, account_id, payment_id, data) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO UPDATE SET object = excluded.object, status = excluded.status,
           account_id = excluded.account_id, payment_id = excluded.payment_id, data = excluded.data
         RETURNING 1
       )
       INSERT INTO ${this.transitions} (id, transaction_id, data)
       SELECT $7, $8, $9 FROM saved`,
      [t.id, t.object, t.status, t.account_id, t.payment_id, json, transition.id, transition.transaction_id, JSON.stringify(transition)],
    );
  }

  async saveIfStatus(t: Transaction, expected: TransactionStatus | 'sending', transition?: Transition, announce?: Announcement) {
    const queue = transition && announce?.targets.length ? [announce.eventId, announce.type, DELIVERY_LEASE_MS, announce.targets] : [];
    const json = JSON.stringify(t);
    const r = await this.query<{ n: number }>(
      `WITH updated AS (
         UPDATE ${this.tx} SET status = $1, data = $2 WHERE id = $3 AND status = $4 RETURNING payment_id, data
       )${givesBack(t) ? `, ${this.giveBack('updated')}` : ''}${
         transition ? `, ins AS (INSERT INTO ${this.transitions} (id, transaction_id, data) SELECT $5, $6, $7 FROM updated)` : ''
       }${
         queue.length
           ? `, told AS (INSERT INTO ${this.deliveries} (event_id, target, transaction_id, type, attempt, next_at)
               SELECT $8, target, $3, $9, 1, clock_timestamp() + $10::int * interval '1 ms' FROM updated, unnest($11::text[]) AS target)`
           : ''
       }
       SELECT count(*)::int AS n FROM updated`,
      [t.status, json, t.id, expected, ...(transition ? [transition.id, transition.transaction_id, JSON.stringify(transition)] : []), ...queue],
    );
    return r.rows[0]?.n === 1;
  }

  // The time is the database's: one clock for all the servers. `SKIP LOCKED` never waits, so a payment that moves is never held.
  async takeDeliveries(target: string, limit: number) {
    const r = await this.query<Delivery & { tx: Partial<Transaction> | null }>(
      `WITH due AS (
         SELECT event_id FROM ${this.deliveries}
         WHERE target = $1 AND next_at IS NOT NULL AND (next_at <= now() OR next_at > now() + $2::int * interval '1 ms')
         ORDER BY next_at LIMIT $3 FOR UPDATE SKIP LOCKED
       ), taken AS (
         UPDATE ${this.deliveries} d SET next_at = clock_timestamp() + $4::int * interval '1 ms', attempt = attempt + 1
         FROM due WHERE d.event_id = due.event_id AND d.target = $1 RETURNING d.*
       )
       SELECT d.event_id AS "eventId", d.target, d.transaction_id AS "transactionId", d.type, d.attempt, t.data AS tx
       FROM taken d LEFT JOIN ${this.tx} t ON t.id = d.transaction_id`,
      [target, DELIVERY_TOO_FAR_MS, limit, DELIVERY_LEASE_MS],
    );
    return r.rows.map(({ tx, ...delivery }) => ({ delivery, tx: tx ? parse(tx) : null }));
  }

  async endDelivery(d: Delivery, retryInMs: number | null) {
    const which = 'WHERE event_id = $1 AND target = $2';
    if (retryInMs === null) await this.query(`DELETE FROM ${this.deliveries} ${which}`, [d.eventId, d.target]);
    else
      await this.query(
        `UPDATE ${this.deliveries} SET next_at = clock_timestamp() + $4::double precision * interval '1 ms' ${which} AND attempt = $3`,
        [d.eventId, d.target, d.attempt, retryInMs === Infinity ? null : retryInMs],
      );
  }

  async countOtherDeliveries(targets: readonly string[]) {
    const r = await this.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${this.deliveries} WHERE next_at IS NOT NULL AND target <> ALL($1)`, [targets]);
    return r.rows[0]!.n;
  }

  async saveSending(t: Transaction, claim?: IdempotencyClaim): Promise<SendingOutcome> {
    await this.migrate();
    let outcome: SendingOutcome = 'saved';
    await this.atomic(async (client) => {
      if (claim) {
        const r = await client.query(
          `INSERT INTO ${this.keys} (account_id, key, fingerprint, transaction_id) VALUES ($1, $2, $3, $4)
           ON CONFLICT (account_id, key) DO NOTHING`,
          [t.account_id, claim.key, claim.fingerprint, t.id],
        );
        if (r.rowCount !== 1) outcome = 'key_used';
      }
      if (outcome === 'saved' && t.object === 'refund') {
        const r = await client.query(
          `UPDATE ${this.tx}
           SET data = jsonb_set(data, '{amount_refunded}', to_jsonb(coalesce((data->>'amount_refunded')::bigint, 0) + $1::bigint))
           WHERE id = $2 AND object = 'payment' AND status = 'succeeded'
             AND coalesce((data->>'amount_refunded')::bigint, 0) + $1::bigint BETWEEN 0 AND (data->>'amount')::bigint`,
          [t.amount, t.payment_id],
        );
        if (r.rowCount !== 1) outcome = 'amount_unavailable';
      }
      if (outcome !== 'saved') return false;
      await client.query(
        `INSERT INTO ${this.tx} (id, object, status, account_id, payment_id, data) VALUES ($1, $2, 'sending', $3, $4, $5)`,
        [t.id, t.object, t.account_id, t.payment_id, JSON.stringify(t)],
      );
      return true;
    });
    return outcome;
  }

  async touchSending(id: string, updatedAt: string) {
    const r = await this.query(
      `UPDATE ${this.tx} SET data = jsonb_set(data, '{updated_at}', to_jsonb($1::text)) WHERE id = $2 AND status = 'sending'`,
      [updatedAt, id],
    );
    return r.rowCount === 1;
  }

  async discardSending(t: Transaction, key?: string) {
    const r = await this.query<{ n: number }>(
      `WITH gone AS (
         DELETE FROM ${this.tx} WHERE id = $1 AND status = 'sending' RETURNING payment_id, data
       ), freed AS (
         DELETE FROM ${this.keys} WHERE account_id = $2 AND key = $3 AND EXISTS (SELECT 1 FROM gone)
       )${t.object === 'refund' ? `, ${this.giveBack('gone')}` : ''}
       SELECT count(*)::int AS n FROM gone`,
      [t.id, t.account_id, key ?? null],
    );
    return r.rows[0]?.n === 1;
  }

  // ponytail: without `id`, reads the whole table. The engine spaces these reads out; add an index if they get slow.
  async listSending(id?: string) {
    const r = await this.query<{ data: Transaction }>(
      `SELECT data FROM ${this.tx} WHERE status = 'sending' AND ($1::text IS NULL OR id = $1)`,
      [id ?? null],
    );
    return r.rows.map((row) => parse(row.data));
  }

  async get(id: string) {
    const r = await this.query<{ data: Transaction }>(`SELECT data FROM ${this.tx} WHERE id = $1 AND status <> 'sending'`, [id]);
    return r.rows[0] ? parse(r.rows[0].data) : null;
  }

  async list(account: string, kind: Transaction['object'], limit: number) {
    const r = await this.query<{ data: Transaction }>(
      `SELECT data FROM ${this.tx} WHERE account_id = $1 AND object = $2 AND status <> 'sending' ORDER BY id DESC LIMIT $3`,
      [account, kind, limit],
    );
    return r.rows.map((row) => parse(row.data));
  }

  async listOpen() {
    const r = await this.query<{ data: Transaction }>(
      `SELECT data FROM ${this.tx} WHERE status IN ('pending', 'unconfirmed')`,
      [],
    );
    return r.rows.map((row) => parse(row.data));
  }

  async listTransitions(transactionId: string) {
    const r = await this.query<{ data: Transition }>(
      `SELECT data FROM ${this.transitions} WHERE transaction_id = $1 ORDER BY seq`,
      [transactionId],
    );
    return r.rows.map((row) => structuredClone(row.data));
  }

  async getIdempotency(account: string, key: string) {
    const r = await this.query<{ fingerprint: string; transaction_id: string }>(
      `SELECT fingerprint, transaction_id FROM ${this.keys} WHERE account_id = $1 AND key = $2`,
      [account, key],
    );
    const row = r.rows[0];
    return row ? { fingerprint: row.fingerprint, transactionId: row.transaction_id } : null;
  }

  /** A step of a statement: the refunds that the step `ended` returns give their amount back to their payment. */
  private giveBack(ended: string) {
    return `given AS (
         UPDATE ${this.tx} p
         SET data = jsonb_set(p.data, '{amount_refunded}', to_jsonb((p.data->>'amount_refunded')::bigint - (r.data->>'amount')::bigint))
         FROM ${ended} r
         WHERE p.id = r.payment_id AND (p.data->>'amount_refunded')::bigint >= (r.data->>'amount')::bigint
       )`;
  }

  async listRefunds(paymentId: string) {
    const r = await this.query<{ data: Transaction }>(
      `SELECT data FROM ${this.tx} WHERE object = 'refund' AND payment_id = $1 AND status <> 'sending' ORDER BY id DESC`,
      [paymentId],
    );
    return r.rows.map((row) => parse(row.data));
  }

  /** Closes the pool the store created. A pool you passed in stays open. */
  async close() {
    if (this.ownsPool) await this.pool.end();
    clearInterval(this.silenceWatch); // after: it ends the queries that would keep the pool open
  }
}

/** Connecting has a limit. Waiting for a free connection of the pool has none. */
class Client extends pg.Client {
  constructor(config?: pg.ClientConfig) {
    super({ ...config, connectionTimeoutMillis: 30_000 });
  }
}

/** The number of the connection in the database. The library has it, its types do not. */
const processId = (client: pg.ClientBase) => (client as unknown as { processID: number }).processID;

/** Which of these connections the database is running a query for, or `null` if it does not say. */
async function stillWorking(connectionString: string, pids: number[], answerMs: number): Promise<number[] | null> {
  let probe: pg.Client | undefined;
  try {
    probe = new pg.Client({ connectionString, connectionTimeoutMillis: answerMs, query_timeout: answerMs });
    probe.on('error', () => {});
    await probe.connect();
    const { rows } = await probe.query<{ me: number; working: number[] }>(
      `SELECT pg_backend_pid() AS me,
              array(SELECT pid FROM pg_stat_activity
                    WHERE pid = ANY($1) AND backend_type = 'client backend' AND state NOT LIKE 'idle%') AS working`,
      [pids],
    );
    // Behind a pooler such as PgBouncer, the numbers we know are not those of the database.
    return rows[0]!.me === processId(probe) ? rows[0]!.working : null;
  } catch {
    return null;
  } finally {
    probe?.end().catch(() => {});
  }
}

/** Rows written by older versions lack newer fields: fill them in. */
function parse(tx: Partial<Transaction>): Transaction {
  return structuredClone({
    ...tx,
    account_id: tx.account_id ?? DEFAULT_ACCOUNT,
    payment_id: tx.payment_id ?? null,
    amount_refunded: tx.amount_refunded ?? 0,
  }) as Transaction;
}
