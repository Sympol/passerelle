import type { Transaction, TransactionStatus } from '../domain/transaction.js';

/** What an Idempotency-Key points to: the request fingerprint and the transaction it created. */
export interface IdempotencyRecord {
  fingerprint: string;
  transactionId: string;
}

/**
 * Storage port. Shipped adapters: `MemoryStore` (default) and `SqliteStore` (`@nativia/passerelle-core/sqlite`).
 * An adapter must make `saveIfStatus` and `reserveIdempotency` atomic, which is what lets
 * several Passerelle processes share one database without charging or notifying twice.
 */
export interface Store {
  /** Inserts or replaces a transaction. */
  save(tx: Transaction): Promise<void>;
  /**
   * Replaces the transaction only if its stored status is still `expected` (compare and set).
   * Returns `false` when another process already moved it, so the caller must not emit an event.
   */
  saveIfStatus(tx: Transaction, expected: TransactionStatus): Promise<boolean>;
  get(id: string): Promise<Transaction | null>;
  list(kind: Transaction['object'], limit: number): Promise<Transaction[]>;
  /** Every pending transaction, to resume polling after a restart. */
  listPending(): Promise<Transaction[]>;
  getIdempotency(key: string): Promise<IdempotencyRecord | null>;
  /**
   * Claims a key before the operator is called. Returns `false` if the key is already claimed
   * (by a finished request or one still in flight).
   */
  reserveIdempotency(key: string, fingerprint: string): Promise<boolean>;
  /** Links a reserved key to the transaction it created. */
  completeIdempotency(key: string, record: IdempotencyRecord): Promise<void>;
  /** Frees a reserved key when the request failed before creating anything. */
  releaseIdempotency(key: string): Promise<void>;
  /**
   * Adds `delta` (negative to give back) to a succeeded payment's `amount_refunded`, atomically,
   * only if the result stays between 0 and the payment amount. Returns `false` otherwise.
   */
  adjustRefunded(paymentId: string, delta: number): Promise<boolean>;
  /** Refunds of one payment, newest first. */
  listRefunds(paymentId: string): Promise<Transaction[]>;
}
