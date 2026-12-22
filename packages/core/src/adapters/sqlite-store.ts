import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_ACCOUNT, givesBack, type Transaction, type TransactionStatus, type Transition } from '../domain/transaction.js';
import { type Announcement, DELIVERY_LEASE_MS, DELIVERY_TOO_FAR_MS, type Delivery, type IdempotencyClaim, type SendingOutcome, type Store } from '../ports/store.js';

/** Schema version written in `PRAGMA user_version`. Each step of `MIGRATIONS` moves it up by one. */
const SCHEMA_VERSION = 2;

export interface SqliteStoreOptions {
  /** How long a write waits for another process holding the lock, in milliseconds. Default 5000. */
  busyTimeoutMs?: number;
}

/**
 * Storage in one SQLite file, with Node's built in `node:sqlite` (no dependency).
 *
 * Ideal for a single server or a few processes on the same machine: the file survives
 * restarts, and each method is atomic, so two processes sharing the file still charge once and never emit two final events. Use `:memory:` for tests.
 *
 * Older files are migrated in place when opened (see `MIGRATIONS`).
 */
export class SqliteStore implements Store {
  private readonly db: DatabaseSync;

  constructor(path: string, options: SqliteStoreOptions = {}) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA busy_timeout = ${Math.max(0, Math.floor(options.busyTimeoutMs ?? 5000))};
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL; -- in WAL mode, NORMAL can lose the last commits in a power cut
    `);
    this.migrate();
  }

  async save(tx: Transaction, transition?: Transition) {
    this.atomic(() => {
      this.db
        .prepare(
          `INSERT INTO transactions (id, object, status, account_id, data) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (id) DO UPDATE SET object = excluded.object, status = excluded.status,
             account_id = excluded.account_id, data = excluded.data`,
        )
        .run(tx.id, tx.object, tx.status, tx.account_id, JSON.stringify(tx));
      if (transition) this.append(transition);
      return true;
    });
  }

  async saveIfStatus(tx: Transaction, expected: TransactionStatus | 'sending', transition?: Transition, announce?: Announcement) {
    return this.atomic(() => {
      const r = this.db
        .prepare('UPDATE transactions SET status = ?, data = ? WHERE id = ? AND status = ?')
        .run(tx.status, JSON.stringify(tx), tx.id, expected);
      if (Number(r.changes) !== 1) return false;
      if (transition) this.append(transition);
      if (givesBack(tx)) this.adjust(tx.payment_id, -tx.amount);
      for (const target of announce?.targets ?? [])
        this.db
          .prepare('INSERT INTO deliveries (event_id, target, transaction_id, type, attempt, next_at) VALUES (?, ?, ?, ?, 1, ?)')
          .run(announce!.eventId, target, tx.id, announce!.type, Date.now() + DELIVERY_LEASE_MS);
      return true;
    });
  }

  // Reads first: a write waits for the lock of another process, and blocks this one, even with nothing to change.
  async takeDeliveries(target: string, limit: number) {
    const now = Date.now();
    // Two reads of the index: one with OR would go through all the deliveries that wait.
    const some = (when: string) => `SELECT rowid AS id, next_at FROM deliveries WHERE target = ? AND next_at ${when}`;
    const due = `SELECT id FROM (${some('<= ?')} UNION ALL ${some('> ?')} ORDER BY next_at LIMIT ?)`;
    const which = [target, now, target, now + DELIVERY_TOO_FAR_MS, limit];
    if (!this.db.prepare(due).get(...which)) return [];
    const rows = this.db
      .prepare(
        `UPDATE deliveries SET next_at = ?, attempt = attempt + 1 WHERE rowid IN (${due})
         RETURNING event_id AS eventId, target, transaction_id AS transactionId, type, attempt`,
      )
      .all(now + DELIVERY_LEASE_MS, ...which) as unknown as Delivery[];
    return Promise.all(rows.map(async (delivery) => ({ delivery, tx: await this.get(delivery.transactionId) })));
  }

  async endDelivery(d: Delivery, retryInMs: number | null) {
    const which = 'WHERE event_id = ? AND target = ?';
    if (retryInMs === null) this.db.prepare(`DELETE FROM deliveries ${which}`).run(d.eventId, d.target);
    else
      this.db
        .prepare(`UPDATE deliveries SET next_at = ? ${which} AND attempt = ?`)
        .run(retryInMs === Infinity ? null : Math.ceil(Date.now() + retryInMs), d.eventId, d.target, d.attempt);
  }

  async countOtherDeliveries(targets: readonly string[]) {
    const { n } = this.db.prepare('SELECT count(*) AS n FROM deliveries WHERE next_at IS NOT NULL AND target NOT IN (SELECT value FROM json_each(?))').get(JSON.stringify(targets)) as { n: number };
    return n;
  }

  async saveSending(tx: Transaction, claim?: IdempotencyClaim): Promise<SendingOutcome> {
    let outcome: SendingOutcome = 'saved';
    this.atomic(() => {
      if (claim) {
        const r = this.db
          .prepare(
            `INSERT INTO idempotency_keys (account_id, key, fingerprint, transaction_id) VALUES (?, ?, ?, ?)
             ON CONFLICT (account_id, key) DO NOTHING`,
          )
          .run(tx.account_id, claim.key, claim.fingerprint, tx.id);
        if (Number(r.changes) !== 1) {
          outcome = 'key_used';
          return false;
        }
      }
      if (tx.object === 'refund' && !this.adjust(tx.payment_id, tx.amount)) {
        outcome = 'amount_unavailable';
        return false;
      }
      this.db
        .prepare("INSERT INTO transactions (id, object, status, account_id, data) VALUES (?, ?, 'sending', ?, ?)")
        .run(tx.id, tx.object, tx.account_id, JSON.stringify(tx));
      return true;
    });
    return outcome;
  }

  async touchSending(id: string, updatedAt: string) {
    const r = this.db
      .prepare("UPDATE transactions SET data = json_set(data, '$.updated_at', ?) WHERE id = ? AND status = 'sending'")
      .run(updatedAt, id);
    return Number(r.changes) === 1;
  }

  async discardSending(tx: Transaction, key?: string) {
    return this.atomic(() => {
      const r = this.db.prepare("DELETE FROM transactions WHERE id = ? AND status = 'sending'").run(tx.id);
      if (Number(r.changes) !== 1) return false;
      if (key !== undefined) this.db.prepare('DELETE FROM idempotency_keys WHERE account_id = ? AND key = ?').run(tx.account_id, key);
      if (tx.object === 'refund') this.adjust(tx.payment_id, -tx.amount);
      return true;
    });
  }

  // ponytail: without `id`, reads the whole table (up to 1 s for 500,000 rows). The engine spaces these reads out; add an index if they get slow.
  async listSending(id?: string) {
    const sql = "SELECT data FROM transactions WHERE status = 'sending'";
    const rows = (id === undefined ? this.db.prepare(sql).all() : this.db.prepare(`${sql} AND id = ?`).all(id)) as { data: string }[];
    return rows.map((r) => parse(r.data));
  }

  async get(id: string) {
    const row = this.db.prepare("SELECT data FROM transactions WHERE id = ? AND status <> 'sending'").get(id) as { data: string } | undefined;
    return row ? parse(row.data) : null;
  }

  async list(account: string, kind: Transaction['object'], limit: number) {
    const rows = this.db
      .prepare("SELECT data FROM transactions WHERE account_id = ? AND object = ? AND status <> 'sending' ORDER BY id DESC LIMIT ?")
      .all(account, kind, limit) as { data: string }[];
    return rows.map((r) => parse(r.data));
  }

  async listOpen() {
    const rows = this.db.prepare("SELECT data FROM transactions WHERE status IN ('pending', 'unconfirmed')").all() as { data: string }[];
    return rows.map((r) => parse(r.data));
  }

  async listTransitions(transactionId: string) {
    const rows = this.db.prepare('SELECT data FROM transitions WHERE transaction_id = ? ORDER BY seq').all(transactionId) as {
      data: string;
    }[];
    return rows.map((r) => JSON.parse(r.data) as Transition);
  }

  async getIdempotency(account: string, key: string) {
    const row = this.db
      .prepare('SELECT fingerprint, transaction_id FROM idempotency_keys WHERE account_id = ? AND key = ?')
      .get(account, key) as { fingerprint: string; transaction_id: string } | undefined;
    return row ? { fingerprint: row.fingerprint, transactionId: row.transaction_id } : null;
  }

  /** Moves a payment's `amount_refunded`, only if it stays between 0 and the payment amount. */
  private adjust(paymentId: string | null, delta: number) {
    const r = this.db
      .prepare(
        `UPDATE transactions
         SET data = json_set(data, '$.amount_refunded', coalesce(json_extract(data, '$.amount_refunded'), 0) + ?)
         WHERE id = ? AND object = 'payment' AND status = 'succeeded'
           AND coalesce(json_extract(data, '$.amount_refunded'), 0) + ? BETWEEN 0 AND json_extract(data, '$.amount')`,
      )
      .run(delta, paymentId, delta);
    return Number(r.changes) === 1;
  }

  async listRefunds(paymentId: string) {
    const rows = this.db
      .prepare("SELECT data FROM transactions WHERE object = 'refund' AND json_extract(data, '$.payment_id') = ? AND status <> 'sending' ORDER BY id DESC")
      .all(paymentId) as { data: string }[];
    return rows.map((r) => parse(r.data));
  }

  /** The schema version of the open file. */
  get schemaVersion(): number {
    return (this.db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  }

  /** Closes the file. The store cannot be used afterwards. */
  close() {
    if (this.db.isOpen) this.db.close();
  }

  private append(t: Transition) {
    this.db.prepare('INSERT INTO transitions (id, transaction_id, data) VALUES (?, ?, ?)').run(t.id, t.transaction_id, JSON.stringify(t));
  }

  /** Runs `fn` in one write transaction: other processes wait, and nothing is written unless it returns `true`. */
  private atomic(fn: () => boolean): boolean {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const ok = fn();
      this.db.exec(ok ? 'COMMIT' : 'ROLLBACK');
      return ok;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  /** Brings the file to `SCHEMA_VERSION`. Safe when several processes open the same file at once. */
  private migrate() {
    if (this.schemaVersion >= SCHEMA_VERSION) return;
    this.atomic(() => {
      for (let v = this.schemaVersion; v < SCHEMA_VERSION; v++) {
        this.db.exec(MIGRATIONS[v]!);
        this.db.exec(`PRAGMA user_version = ${v + 1}`);
      }
      return true;
    });
  }
}

/**
 * `MIGRATIONS[n]` moves a file from version n to n + 1. Never edit a released step: add one.
 * Step 0 creates the original tables if they are missing, so new and old files take the same path.
 */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    object TEXT NOT NULL,
    status TEXT NOT NULL,
    data TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS idempotency_keys (
    key TEXT PRIMARY KEY,
    fingerprint TEXT NOT NULL,
    transaction_id TEXT NOT NULL
  ) STRICT;

  -- ADR 0015: every record belongs to an account.
  ALTER TABLE transactions ADD COLUMN account_id TEXT NOT NULL DEFAULT '${DEFAULT_ACCOUNT}';
  UPDATE transactions SET data = json_set(data, '$.account_id', account_id) WHERE json_extract(data, '$.account_id') IS NULL;
  DROP INDEX IF EXISTS transactions_object_id;
  CREATE INDEX transactions_account_object_id ON transactions (account_id, object, id DESC);
  CREATE INDEX IF NOT EXISTS transactions_refunds ON transactions (json_extract(data, '$.payment_id'), id DESC) WHERE object = 'refund';

  CREATE TABLE idempotency_keys_v1 (
    account_id TEXT NOT NULL,
    key TEXT NOT NULL,
    fingerprint TEXT NOT NULL,
    transaction_id TEXT NOT NULL,
    PRIMARY KEY (account_id, key)
  ) STRICT;
  INSERT INTO idempotency_keys_v1 (account_id, key, fingerprint, transaction_id)
    SELECT '${DEFAULT_ACCOUNT}', key, fingerprint, transaction_id FROM idempotency_keys;
  DROP TABLE idempotency_keys;
  ALTER TABLE idempotency_keys_v1 RENAME TO idempotency_keys;

  -- ADR 0014: open transactions include unconfirmed ones, and every status change is logged.
  DROP INDEX IF EXISTS transactions_pending;
  CREATE INDEX transactions_open ON transactions (status) WHERE status IN ('pending', 'unconfirmed');
  CREATE TABLE transitions (
    seq INTEGER PRIMARY KEY,
    id TEXT NOT NULL UNIQUE,
    transaction_id TEXT NOT NULL,
    data TEXT NOT NULL
  ) STRICT;
  CREATE INDEX transitions_transaction ON transitions (transaction_id, seq);
  CREATE TRIGGER transitions_append_only_update BEFORE UPDATE ON transitions BEGIN SELECT RAISE(ABORT, 'transitions are append only'); END;
  CREATE TRIGGER transitions_append_only_delete BEFORE DELETE ON transitions BEGIN SELECT RAISE(ABORT, 'transitions are append only'); END;
  `,
  `
  CREATE TABLE deliveries (
    event_id TEXT NOT NULL,
    target TEXT NOT NULL,
    transaction_id TEXT NOT NULL,
    type TEXT NOT NULL,
    attempt INTEGER NOT NULL,
    next_at INTEGER,
    PRIMARY KEY (event_id, target)
  ) STRICT;
  CREATE INDEX deliveries_due ON deliveries (target, next_at) WHERE next_at IS NOT NULL;
  `,
];

/** Rows written by older versions lack newer fields: fill them in. */
function parse(data: string): Transaction {
  const tx = JSON.parse(data) as Partial<Transaction>;
  return {
    ...tx,
    account_id: tx.account_id ?? DEFAULT_ACCOUNT,
    payment_id: tx.payment_id ?? null,
    amount_refunded: tx.amount_refunded ?? 0,
  } as Transaction;
}
