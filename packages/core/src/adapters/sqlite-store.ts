import { DatabaseSync } from 'node:sqlite';
import type { Transaction, TransactionStatus } from '../domain/transaction.js';
import type { IdempotencyRecord, Store } from '../ports/store.js';

const RESERVED = '';

export interface SqliteStoreOptions {
  /** How long a write waits for another process holding the lock, in milliseconds. Default 5000. */
  busyTimeoutMs?: number;
}

/**
 * Storage in one SQLite file, with Node's built in `node:sqlite` (no dependency).
 *
 * Ideal for a single server or a few processes on the same machine: the file survives
 * restarts, and `saveIfStatus` and `reserveIdempotency` are single atomic statements, so two
 * processes sharing the file still charge and notify once. Use `:memory:` for tests.
 */
export class SqliteStore implements Store {
  private readonly db: DatabaseSync;

  constructor(path: string, options: SqliteStoreOptions = {}) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA busy_timeout = ${Math.max(0, Math.floor(options.busyTimeoutMs ?? 5000))};
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY,
        object TEXT NOT NULL,
        status TEXT NOT NULL,
        data TEXT NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS transactions_object_id ON transactions (object, id DESC);
      CREATE INDEX IF NOT EXISTS transactions_pending ON transactions (status) WHERE status = 'pending';
      CREATE INDEX IF NOT EXISTS transactions_refunds ON transactions (json_extract(data, '$.payment_id'), id DESC) WHERE object = 'refund';
      CREATE TABLE IF NOT EXISTS idempotency_keys (
        key TEXT PRIMARY KEY,
        fingerprint TEXT NOT NULL,
        transaction_id TEXT NOT NULL
      ) STRICT;
    `);
  }

  async save(tx: Transaction) {
    this.db
      .prepare(
        `INSERT INTO transactions (id, object, status, data) VALUES (?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET object = excluded.object, status = excluded.status, data = excluded.data`,
      )
      .run(tx.id, tx.object, tx.status, JSON.stringify(tx));
  }

  async saveIfStatus(tx: Transaction, expected: TransactionStatus) {
    const r = this.db
      .prepare('UPDATE transactions SET status = ?, data = ? WHERE id = ? AND status = ?')
      .run(tx.status, JSON.stringify(tx), tx.id, expected);
    return Number(r.changes) === 1;
  }

  async get(id: string) {
    const row = this.db.prepare('SELECT data FROM transactions WHERE id = ?').get(id) as { data: string } | undefined;
    return row ? parse(row.data) : null;
  }

  async list(kind: Transaction['object'], limit: number) {
    const rows = this.db
      .prepare('SELECT data FROM transactions WHERE object = ? ORDER BY id DESC LIMIT ?')
      .all(kind, limit) as { data: string }[];
    return rows.map((r) => parse(r.data));
  }

  async listPending() {
    const rows = this.db.prepare("SELECT data FROM transactions WHERE status = 'pending'").all() as { data: string }[];
    return rows.map((r) => parse(r.data));
  }

  async getIdempotency(key: string) {
    const row = this.db.prepare('SELECT fingerprint, transaction_id FROM idempotency_keys WHERE key = ?').get(key) as
      | { fingerprint: string; transaction_id: string }
      | undefined;
    return row ? { fingerprint: row.fingerprint, transactionId: row.transaction_id } : null;
  }

  async reserveIdempotency(key: string, fingerprint: string) {
    const r = this.db
      .prepare('INSERT INTO idempotency_keys (key, fingerprint, transaction_id) VALUES (?, ?, ?) ON CONFLICT (key) DO NOTHING')
      .run(key, fingerprint, RESERVED);
    return Number(r.changes) === 1;
  }

  async completeIdempotency(key: string, record: IdempotencyRecord) {
    this.db
      .prepare(
        `INSERT INTO idempotency_keys (key, fingerprint, transaction_id) VALUES (?, ?, ?)
         ON CONFLICT (key) DO UPDATE SET fingerprint = excluded.fingerprint, transaction_id = excluded.transaction_id`,
      )
      .run(key, record.fingerprint, record.transactionId);
  }

  async releaseIdempotency(key: string) {
    this.db.prepare('DELETE FROM idempotency_keys WHERE key = ?').run(key);
  }

  async adjustRefunded(paymentId: string, delta: number) {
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
      .prepare("SELECT data FROM transactions WHERE object = 'refund' AND json_extract(data, '$.payment_id') = ? ORDER BY id DESC")
      .all(paymentId) as { data: string }[];
    return rows.map((r) => parse(r.data));
  }

  /** Closes the file. The store cannot be used afterwards. */
  close() {
    if (this.db.isOpen) this.db.close();
  }
}

/** Rows written before refunds existed lack the refund fields: fill them in. */
function parse(data: string): Transaction {
  const tx = JSON.parse(data) as Partial<Transaction>;
  return { ...tx, payment_id: tx.payment_id ?? null, amount_refunded: tx.amount_refunded ?? 0 } as Transaction;
}
