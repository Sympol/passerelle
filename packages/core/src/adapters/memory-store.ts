import { givesBack, OPEN_STATUSES, type Transaction, type TransactionStatus, type Transition } from '../domain/transaction.js';
import type { IdempotencyClaim, IdempotencyRecord, SendingOutcome, Store } from '../ports/store.js';

/** Default storage: everything in memory. Fine for development and tests, lost on restart. */
export class MemoryStore implements Store {
  private readonly txs = new Map<string, Transaction>();
  private readonly sending = new Map<string, Transaction>();
  private readonly transitions = new Map<string, Transition[]>();
  private readonly idem = new Map<string, IdempotencyRecord>();

  async save(tx: Transaction, transition?: Transition) {
    this.txs.set(tx.id, structuredClone(tx));
    if (transition) this.append(transition);
  }
  async saveIfStatus(tx: Transaction, expected: TransactionStatus | 'sending', transition?: Transition) {
    if (expected === 'sending' ? !this.sending.delete(tx.id) : this.txs.get(tx.id)?.status !== expected) return false;
    this.txs.set(tx.id, structuredClone(tx));
    if (transition) this.append(transition);
    if (givesBack(tx)) this.adjust(tx.payment_id, -tx.amount);
    return true;
  }
  async saveSending(tx: Transaction, claim?: IdempotencyClaim): Promise<SendingOutcome> {
    if (claim && this.idem.has(idemKey(tx.account_id, claim.key))) return 'key_used';
    if (tx.object === 'refund' && !this.adjust(tx.payment_id, tx.amount)) return 'amount_unavailable';
    if (claim) this.idem.set(idemKey(tx.account_id, claim.key), { fingerprint: claim.fingerprint, transactionId: tx.id });
    this.sending.set(tx.id, structuredClone(tx));
    return 'saved';
  }
  async touchSending(id: string, updatedAt: string) {
    const tx = this.sending.get(id);
    if (tx) tx.updated_at = updatedAt;
    return !!tx;
  }
  async discardSending(tx: Transaction, key?: string) {
    if (!this.sending.delete(tx.id)) return false;
    if (key !== undefined) this.idem.delete(idemKey(tx.account_id, key));
    if (tx.object === 'refund') this.adjust(tx.payment_id, -tx.amount);
    return true;
  }
  async listSending(id?: string) {
    return [...this.sending.values()].filter((t) => id === undefined || t.id === id).map((t) => structuredClone(t));
  }
  async get(id: string) {
    const tx = this.txs.get(id);
    return tx ? structuredClone(tx) : null;
  }
  async list(account: string, kind: Transaction['object'], limit: number) {
    return [...this.txs.values()]
      .filter((t) => t.account_id === account && t.object === kind)
      .sort((a, b) => (a.id < b.id ? 1 : -1))
      .slice(0, limit)
      .map((t) => structuredClone(t));
  }
  async listOpen() {
    return [...this.txs.values()].filter((t) => OPEN_STATUSES.includes(t.status)).map((t) => structuredClone(t));
  }
  async listTransitions(transactionId: string) {
    return (this.transitions.get(transactionId) ?? []).map((t) => ({ ...t }));
  }
  async getIdempotency(account: string, key: string) {
    const r = this.idem.get(idemKey(account, key));
    return r ? { ...r } : null;
  }
  async listRefunds(paymentId: string) {
    return [...this.txs.values()]
      .filter((t) => t.object === 'refund' && t.payment_id === paymentId)
      .sort((a, b) => (a.id < b.id ? 1 : -1))
      .map((t) => structuredClone(t));
  }

  private adjust(paymentId: string | null, delta: number) {
    const p = this.txs.get(paymentId ?? '');
    if (!p || p.object !== 'payment' || p.status !== 'succeeded') return false;
    const next = (p.amount_refunded ?? 0) + delta;
    if (next < 0 || next > p.amount) return false;
    p.amount_refunded = next;
    return true;
  }

  private append(t: Transition) {
    const list = this.transitions.get(t.transaction_id) ?? [];
    list.push({ ...t });
    this.transitions.set(t.transaction_id, list);
  }
}

/** A JSON pair cannot collide, whatever characters the account or the key contain. */
const idemKey = (account: string, key: string) => JSON.stringify([account, key]);
