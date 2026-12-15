import type { Transaction, TransactionStatus } from '../domain/transaction.js';
import type { IdempotencyRecord, Store } from '../ports/store.js';

const RESERVED = '';

/** Default storage: everything in memory. Fine for development and tests, lost on restart. */
export class MemoryStore implements Store {
  private readonly txs = new Map<string, Transaction>();
  private readonly idem = new Map<string, IdempotencyRecord>();

  async save(tx: Transaction) {
    this.txs.set(tx.id, structuredClone(tx));
  }
  async saveIfStatus(tx: Transaction, expected: TransactionStatus) {
    if (this.txs.get(tx.id)?.status !== expected) return false;
    this.txs.set(tx.id, structuredClone(tx));
    return true;
  }
  async get(id: string) {
    const tx = this.txs.get(id);
    return tx ? structuredClone(tx) : null;
  }
  async list(kind: Transaction['object'], limit: number) {
    return [...this.txs.values()]
      .filter((t) => t.object === kind)
      .sort((a, b) => (a.id < b.id ? 1 : -1))
      .slice(0, limit)
      .map((t) => structuredClone(t));
  }
  async listPending() {
    return [...this.txs.values()].filter((t) => t.status === 'pending').map((t) => structuredClone(t));
  }
  async getIdempotency(key: string) {
    const r = this.idem.get(key);
    return r ? { ...r } : null;
  }
  async reserveIdempotency(key: string, fingerprint: string) {
    if (this.idem.has(key)) return false;
    this.idem.set(key, { fingerprint, transactionId: RESERVED });
    return true;
  }
  async completeIdempotency(key: string, record: IdempotencyRecord) {
    this.idem.set(key, { ...record });
  }
  async releaseIdempotency(key: string) {
    this.idem.delete(key);
  }
  async adjustRefunded(paymentId: string, delta: number) {
    const p = this.txs.get(paymentId);
    if (!p || p.object !== 'payment' || p.status !== 'succeeded') return false;
    const next = (p.amount_refunded ?? 0) + delta;
    if (next < 0 || next > p.amount) return false;
    p.amount_refunded = next;
    return true;
  }
  async listRefunds(paymentId: string) {
    return [...this.txs.values()]
      .filter((t) => t.object === 'refund' && t.payment_id === paymentId)
      .sort((a, b) => (a.id < b.id ? 1 : -1))
      .map((t) => structuredClone(t));
  }
}
