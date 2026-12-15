import type { Transaction } from './types.js';

export interface IdempotencyRecord {
  fingerprint: string;
  status: number;
  body: unknown;
}

/** Storage backend. The default keeps everything in memory; SQL backends are on the roadmap. */
export interface Store {
  save(tx: Transaction): Promise<void>;
  get(id: string): Promise<Transaction | null>;
  list(kind: Transaction['object'], limit: number): Promise<Transaction[]>;
  getIdempotency(key: string): Promise<IdempotencyRecord | null>;
  setIdempotency(key: string, record: IdempotencyRecord): Promise<void>;
}

export class MemoryStore implements Store {
  private readonly txs = new Map<string, Transaction>();
  private readonly idem = new Map<string, IdempotencyRecord>();

  async save(tx: Transaction) {
    this.txs.set(tx.id, structuredClone(tx));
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
  async getIdempotency(key: string) {
    return this.idem.get(key) ?? null;
  }
  async setIdempotency(key: string, record: IdempotencyRecord) {
    this.idem.set(key, record);
  }
}
