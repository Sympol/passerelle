import type { Transaction, TransactionStatus, Transition } from '../domain/transaction.js';

/** What an Idempotency-Key points to: the request fingerprint and the transaction it created. */
export interface IdempotencyRecord {
  fingerprint: string;
  transactionId: string;
}

/**
 * Whether a request may be sent: `key_used` when its key is already linked to a transaction,
 * `amount_unavailable` when a refund asks for more than what is left of its payment.
 */
export type SendingOutcome = 'saved' | 'key_used' | 'amount_unavailable';

/** The Idempotency-Key a request comes with. */
export interface IdempotencyClaim {
  key: string;
  fingerprint: string;
}

/**
 * Storage port. Shipped adapters: `MemoryStore` (default) and `SqliteStore` (`@nativia/passerelle-core/sqlite`).
 * An adapter must make each method atomic, which is what lets several Passerelle processes
 * share one database without charging or notifying twice.
 *
 * A transaction is first recorded as `sending`, before the operator is called (ADR 0019). Until
 * `saveIfStatus(tx, 'sending', ...)` makes it visible, only `listSending` returns it.
 *
 * Every record belongs to an account (ADR 0015). Lists and idempotency keys are scoped by
 * account; ids are globally unique, so `get` reads by id and the engine checks the owner.
 */
export interface Store {
  /**
   * Inserts or replaces a transaction. With a `transition`, appends it in the same atomic step
   * (the creation line, `from: null`).
   */
  save(tx: Transaction, transition?: Transition): Promise<void>;
  /**
   * Replaces the transaction only if its stored status is still `expected` (compare and set), and
   * appends `transition` in the same atomic step. Returns `false` when another process already
   * moved it: nothing is written, and the caller must not emit an event. A refund that ends any
   * other way than `succeeded` gives its amount back to the payment in the same step.
   */
  saveIfStatus(tx: Transaction, expected: TransactionStatus | 'sending', transition?: Transition): Promise<boolean>;
  /**
   * Records a request about to be sent, in one atomic step with what it takes: the link from its
   * key (`claim`) and, for a refund, its amount on the payment. `amount_refunded` of a succeeded
   * payment never leaves 0 to the payment amount; it is a cache, the truth is the sum of the
   * refunds that did not fail (ADR 0014). Anything but `saved` writes nothing.
   */
  saveSending(tx: Transaction, claim?: IdempotencyClaim): Promise<SendingOutcome>;
  /** Says the sender is alive, by moving `updated_at`. Returns `false` if the request is no longer `sending`. */
  touchSending(id: string, updatedAt: string): Promise<boolean>;
  /**
   * Forgets a request the operator refused, frees its key and gives back the amount of a refund,
   * in one atomic step. Returns `false` and writes nothing if it is no longer `sending`.
   */
  discardSending(tx: Transaction, key?: string): Promise<boolean>;
  /** Requests being sent, of every account, or only the one with this id. */
  listSending(id?: string): Promise<Transaction[]>;
  get(id: string): Promise<Transaction | null>;
  list(account: string, kind: Transaction['object'], limit: number): Promise<Transaction[]>;
  /** Every open (`pending` or `unconfirmed`) transaction of every account, to resume follow-up after a restart. */
  listOpen(): Promise<Transaction[]>;
  /** The history of one transaction, oldest first. Append only: never updated or deleted. */
  listTransitions(transactionId: string): Promise<Transition[]>;
  getIdempotency(account: string, key: string): Promise<IdempotencyRecord | null>;
  /** Refunds of one payment, newest first. */
  listRefunds(paymentId: string): Promise<Transaction[]>;
}
