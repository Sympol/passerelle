import { createHash } from 'node:crypto';
import type { Connector, ConnectorRequest, ConnectorResult } from '../ports/connector.js';
import { ApiError, ConnectorError } from '../domain/errors.js';
import { newId } from '../domain/ids.js';
import { type Logger, silentLogger } from '../ports/logger.js';
import { detectOperator, normalizePhone } from '../domain/phone.js';
import { MemoryStore } from '../adapters/memory-store.js';
import type { Store } from '../ports/store.js';
import {
  type CreateRefundInput,
  type CreateTransactionInput,
  FINAL_STATUSES,
  OPERATORS,
  type Operator,
  type PasserelleEvent,
  type Transaction,
  type TransactionKind,
} from '../domain/transaction.js';
import type { EventPublisher } from '../ports/event-publisher.js';

export interface EngineOptions {
  connectors: Connector[];
  store?: Store;
  /** Where final events are published, e.g. the signed webhook dispatcher. */
  publishers?: EventPublisher[];
  logger?: Logger;
  /** First status check after this delay, then grows by 1.5x up to `maxPollIntervalMs`. */
  pollIntervalMs?: number;
  maxPollIntervalMs?: number;
  /** A transaction still pending after this delay is marked `expired`. Default: 5 minutes. */
  expireAfterMs?: number;
  /**
   * Retries when the operator is temporarily unavailable at creation. Default: 3.
   * Only for connectors that declare `idempotentInitiate`: retrying the others could charge twice.
   */
  initiateRetries?: number;
  initiateRetryDelayMs?: number;
  /**
   * When `initiate` got no answer and the operator does not know the transaction yet, how long
   * to keep asking before failing it with `operator_unavailable`. Default 30s.
   */
  unknownOutcomeGraceMs?: number;
}

export type EventListener = (event: PasserelleEvent) => void;

export interface CreateOptions {
  /** Same key and same request: the first transaction is returned, the operator is not called again. */
  idempotencyKey?: string;
}

export interface CreateResult {
  transaction: Transaction;
  /** `true` when an earlier request with the same Idempotency-Key created this transaction. */
  replayed: boolean;
}

/**
 * Application service (use cases) of the hexagon. It depends only on ports: connectors,
 * store, publishers and logger, so every adapter can be swapped without touching it.
 *
 * The orchestrator: validates requests, routes them to the right connector, follows each
 * transaction until a final status, and emits normalized events.
 */
export class Engine {
  readonly store: Store;
  private readonly connectors = new Map<Operator, Connector>();
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly listeners = new Set<EventListener>();
  private readonly log: Logger;

  private get expireAfterMs() {
    return this.options.expireAfterMs ?? 300_000;
  }

  constructor(private readonly options: EngineOptions) {
    for (const c of options.connectors) this.connectors.set(c.operator, c);
    this.store = options.store ?? new MemoryStore();
    this.log = options.logger ?? silentLogger;
  }

  listConnectors(): Connector[] {
    return [...this.connectors.values()];
  }

  onEvent(listener: EventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async create(kind: TransactionKind, input: CreateTransactionInput, options: CreateOptions = {}): Promise<Transaction> {
    return (await this.execute(kind, input, options)).transaction;
  }

  /**
   * Creates a transaction exactly once per Idempotency-Key. The key is reserved in the store
   * before the operator is called, so 2 identical requests arriving together cannot both charge.
   */
  async execute(kind: TransactionKind, input: CreateTransactionInput, options: CreateOptions = {}): Promise<CreateResult> {
    const key = options.idempotencyKey;
    if (kind === 'refund') throw new ApiError(400, 'invalid_request', 'Create refunds with refund(paymentId), not execute()');
    if (key === undefined) return { transaction: await this.initiate(kind, input), replayed: false };
    return this.once(key, `${kind}:${JSON.stringify(input)}`, () => this.initiate(kind, input));
  }

  /**
   * Gives money back to the payer of a succeeded payment, in full or in part. The amount is
   * reserved on the payment before the operator is called, so concurrent refunds (even from
   * several processes sharing the store) can never return more than was paid.
   */
  async refund(paymentId: string, input: CreateRefundInput = {}, options: CreateOptions = {}): Promise<CreateResult> {
    const key = options.idempotencyKey;
    if (key === undefined) return { transaction: await this.initiateRefund(paymentId, input), replayed: false };
    return this.once(key, `refund:${paymentId}:${JSON.stringify(input)}`, () => this.initiateRefund(paymentId, input));
  }

  listRefunds(paymentId: string): Promise<Transaction[]> {
    return this.store.listRefunds(paymentId);
  }

  /** Runs `create` at most once per Idempotency-Key, and replays its result afterwards. */
  private async once(key: string, request: string, create: () => Promise<Transaction>): Promise<CreateResult> {
    if (key.length === 0 || key.length > 255) throw new ApiError(400, 'invalid_request', 'Idempotency-Key must be 1 to 255 characters');
    const fingerprint = createHash('sha256').update(request).digest('hex');
    if (!(await this.store.reserveIdempotency(key, fingerprint))) {
      const existing = await this.store.getIdempotency(key);
      if (existing && existing.fingerprint !== fingerprint)
        throw new ApiError(409, 'idempotency_conflict', 'This Idempotency-Key was already used with a different request');
      if (!existing?.transactionId)
        throw new ApiError(409, 'idempotency_conflict', 'A request with this Idempotency-Key is still in progress. Retry in a moment.');
      return { transaction: await this.get(existing.transactionId), replayed: true };
    }
    try {
      const transaction = await create();
      await this.store.completeIdempotency(key, { fingerprint, transactionId: transaction.id });
      return { transaction, replayed: false };
    } catch (err) {
      await this.store.releaseIdempotency(key);
      throw err;
    }
  }

  /** Resumes polling of pending transactions, e.g. after a restart with a persistent store. */
  async resume(): Promise<number> {
    const pending = await this.store.listPending();
    for (const tx of pending) this.schedulePoll(tx);
    return pending.length;
  }

  private async initiate(kind: TransactionKind, input: CreateTransactionInput): Promise<Transaction> {
    const { connector, phone } = this.validate(kind, input);
    const now = new Date();
    const tx: Transaction = {
      id: newId(kind === 'payment' ? 'pay' : 'po'),
      object: kind,
      amount: input.amount,
      currency: input.currency,
      operator: connector.operator,
      phone,
      status: 'pending',
      failure_code: null,
      failure_message: null,
      reference: input.reference ?? null,
      description: input.description ?? null,
      metadata: input.metadata ?? {},
      operator_reference: null,
      payment_id: null,
      amount_refunded: 0,
      next_action: null,
      livemode: connector.livemode,
      created_at: now.toISOString(),
      expires_at: new Date(now.getTime() + this.expireAfterMs).toISOString(),
      updated_at: now.toISOString(),
    };

    const result = await this.initiateWithRetry(connector, toRequest(tx));
    if (result) {
      tx.operator_reference = result.operatorReference;
      if (result.redirectUrl) tx.next_action = { type: 'redirect', url: result.redirectUrl };
    }
    await this.store.save(tx);
    this.log.info(`${kind} ${tx.id} created: ${tx.amount} ${tx.currency} via ${connector.name}`);
    if (result) await this.apply(tx, result);
    else this.schedulePoll(tx);
    return (await this.store.get(tx.id))!;
  }

  private async initiateRefund(paymentId: string, input: CreateRefundInput): Promise<Transaction> {
    if (!input || typeof input !== 'object') throw new ApiError(400, 'invalid_request', 'Body must be a JSON object');
    const payment = await this.get(paymentId);
    if (payment.object !== 'payment') throw new ApiError(404, 'not_found', `No payment with id ${paymentId}`);
    if (payment.status !== 'succeeded')
      throw new ApiError(400, 'invalid_request', `Only a succeeded payment can be refunded; this one is ${payment.status}`);
    const left = payment.amount - payment.amount_refunded;
    if (input.amount === undefined && left <= 0) throw new ApiError(400, 'invalid_request', 'This payment is already fully refunded');
    const amount = input.amount ?? left;
    if (!Number.isInteger(amount) || amount <= 0)
      throw new ApiError(400, 'invalid_request', 'amount must be a positive integer in the smallest currency unit', 'amount');
    if (input.reason !== undefined && typeof input.reason !== 'string')
      throw new ApiError(400, 'invalid_request', 'reason must be a string', 'reason');
    checkMetadata(input.metadata);
    const connector = this.connectors.get(payment.operator);
    if (!connector?.supportsRefunds)
      throw new ApiError(400, 'operator_not_supported', `${connector?.name ?? payment.operator} does not support refunds yet`, 'operator');
    if (!(await this.store.adjustRefunded(payment.id, amount)))
      throw new ApiError(400, 'invalid_request', `amount is more than what is left to refund (${left})`, 'amount');

    const now = new Date();
    const tx: Transaction = {
      id: newId('re'),
      object: 'refund',
      amount,
      currency: payment.currency,
      operator: payment.operator,
      phone: payment.phone,
      status: 'pending',
      failure_code: null,
      failure_message: null,
      reference: payment.reference,
      description: input.reason ?? null,
      metadata: input.metadata ?? {},
      operator_reference: null,
      payment_id: payment.id,
      amount_refunded: 0,
      next_action: null,
      livemode: connector.livemode,
      created_at: now.toISOString(),
      expires_at: new Date(now.getTime() + this.expireAfterMs).toISOString(),
      updated_at: now.toISOString(),
    };
    let result: ConnectorResult | null;
    try {
      result = await this.initiateWithRetry(connector, { ...toRequest(tx), paymentOperatorReference: payment.operator_reference ?? '' });
    } catch (err) {
      await this.store.adjustRefunded(payment.id, -amount);
      throw err;
    }
    if (result) tx.operator_reference = result.operatorReference;
    await this.store.save(tx);
    this.log.info(`refund ${tx.id} of ${payment.id} created: ${tx.amount} ${tx.currency} via ${connector.name}`);
    if (result) await this.apply(tx, result);
    else this.schedulePoll(tx);
    return (await this.store.get(tx.id))!;
  }

  async get(id: string): Promise<Transaction> {
    const tx = await this.store.get(id);
    if (!tx) throw new ApiError(404, 'not_found', `No transaction with id ${id}`);
    return tx;
  }

  list(kind: TransactionKind, limit = 20): Promise<Transaction[]> {
    return this.store.list(kind, Math.min(Math.max(limit, 1), 100));
  }

  /** Asks the operator for the latest status right now. */
  async refresh(id: string): Promise<Transaction> {
    const tx = await this.get(id);
    if (FINAL_STATUSES.includes(tx.status)) return tx;
    const connector = this.connectors.get(tx.operator);
    if (!connector) return tx;
    try {
      if (tx.operator_reference) await this.apply(tx, await connector.getStatus(toRequest(tx), tx.operator_reference));
      else await this.recover(tx, connector);
    } catch (err) {
      this.log.warn(`status check failed for ${tx.id}: ${err instanceof Error ? err.message : err}`);
    }
    return this.get(id);
  }

  close() {
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
    for (const p of this.options.publishers ?? []) p.close?.();
  }

  private validate(kind: TransactionKind, input: CreateTransactionInput) {
    if (!input || typeof input !== 'object') throw new ApiError(400, 'invalid_request', 'Body must be a JSON object');
    if (!Number.isInteger(input.amount) || input.amount <= 0)
      throw new ApiError(400, 'invalid_request', 'amount must be a positive integer in the smallest currency unit', 'amount');
    if (typeof input.currency !== 'string' || !/^[A-Z]{3}$/.test(input.currency))
      throw new ApiError(400, 'invalid_request', 'currency must be an ISO 4217 code such as XAF', 'currency');
    const phone = typeof input.phone === 'string' ? normalizePhone(input.phone) : null;
    if (!phone) throw new ApiError(400, 'invalid_request', 'phone must be in international format, e.g. +237670000000', 'phone');
    if (input.operator !== undefined && !OPERATORS.includes(input.operator))
      throw new ApiError(400, 'invalid_request', `operator must be one of ${OPERATORS.join(', ')}`, 'operator');
    checkMetadata(input.metadata);
    const operator = input.operator ?? detectOperator(phone);
    if (!operator)
      throw new ApiError(400, 'invalid_request', 'operator is required: it could not be guessed from the phone number', 'operator');
    const connector = this.connectors.get(operator);
    if (!connector) throw new ApiError(400, 'operator_not_supported', `No connector is configured for ${operator}`, 'operator');
    if (!connector.currencies.includes(input.currency))
      throw new ApiError(400, 'invalid_request', `${connector.name} does not accept ${input.currency}`, 'currency');
    if (kind === 'payout' && !connector.supportsPayouts)
      throw new ApiError(400, 'operator_not_supported', `${connector.name} does not support payouts yet`, 'operator');
    return { connector, phone };
  }

  /**
   * `initiate` got no answer, so we do not know whether the operator has the transaction.
   * Asks it by our own id: found, the transaction goes on normally; still unknown after a grace
   * period, it fails with `operator_unavailable`. Never reports a failure the operator may contradict.
   */
  private async recover(tx: Transaction, connector: Connector) {
    if (!connector.findByRequestId) return;
    const found = await connector.findByRequestId(toRequest(tx));
    if (found) {
      const known: Transaction = {
        ...tx,
        operator_reference: found.operatorReference,
        next_action: found.redirectUrl ? { type: 'redirect', url: found.redirectUrl } : tx.next_action,
        updated_at: new Date().toISOString(),
      };
      if (!(await this.store.saveIfStatus(known, 'pending'))) return;
      this.log.info(`${tx.object} ${tx.id} found at ${connector.name} after a lost answer`);
      await this.apply(known, found);
      return;
    }
    if (Date.now() - Date.parse(tx.created_at) < (this.options.unknownOutcomeGraceMs ?? 30_000)) return;
    await this.apply(tx, {
      operatorReference: '',
      status: 'failed',
      failureCode: 'operator_unavailable',
      failureMessage: 'The operator never received the request',
    });
  }

  /** Calls `initiate`, retrying when that is safe. `null` means the answer was lost (see recover). */
  private async initiateWithRetry(connector: Connector, request: ConnectorRequest): Promise<ConnectorResult | null> {
    const retries = connector.idempotentInitiate ? (this.options.initiateRetries ?? 3) : 0;
    const baseDelay = this.options.initiateRetryDelayMs ?? 500;
    for (let attempt = 0; ; attempt++) {
      try {
        return await connector.initiate(request);
      } catch (err) {
        const retryable = err instanceof ConnectorError && err.retryable;
        if (!retryable || attempt >= retries) {
          const message = err instanceof Error ? err.message : String(err);
          if (err instanceof ConnectorError && err.maybeReceived && connector.findByRequestId) {
            this.log.warn(`${connector.name}: no answer (${message}), asking the operator whether it got the request`);
            return null;
          }
          throw new ApiError(502, 'operator_error', `${connector.name}: ${message}`);
        }
        const delay = baseDelay * 2 ** attempt;
        this.log.warn(`${connector.name} unavailable (${(err as Error).message}), retry ${attempt + 1}/${retries} in ${delay}ms`);
        await sleep(delay);
      }
    }
  }

  /**
   * Moves a transaction to the status the operator reported. The store's compare and set
   * guarantees one final event per transaction, even if a poll, a refresh and the expiry
   * timer race each other, or several processes share the store.
   */
  private async apply(tx: Transaction, result: ConnectorResult) {
    if (result.status === 'pending' || tx.status !== 'pending') {
      if (tx.status === 'pending') this.schedulePoll(tx);
      return;
    }
    const next: Transaction = {
      ...tx,
      status: result.status,
      failure_code: result.failureCode ?? null,
      failure_message: result.failureMessage ?? null,
      next_action: null,
      updated_at: new Date().toISOString(),
    };
    if (!(await this.store.saveIfStatus(next, 'pending'))) return;
    this.clearPoll(tx.id);
    // A refund that did not go through gives its amount back to the payment.
    if (next.object === 'refund' && next.payment_id && next.status !== 'succeeded')
      await this.store.adjustRefunded(next.payment_id, -next.amount);
    this.log.info(`${next.object} ${next.id} ${next.status}${next.failure_code ? ` (${next.failure_code})` : ''}`);
    this.emit(next);
  }

  private schedulePoll(tx: Transaction, interval = this.options.pollIntervalMs ?? 1_000) {
    if (this.timers.has(tx.id)) return;
    const expireAt = Date.parse(tx.expires_at);
    const run = async () => {
      this.timers.delete(tx.id);
      const current = await this.store.get(tx.id);
      if (!current || current.status !== 'pending') return;
      if (Date.now() >= expireAt) {
        await this.apply(current, {
          operatorReference: current.operator_reference ?? '',
          status: 'expired',
          failureCode: 'timeout',
          failureMessage: 'The customer did not confirm in time',
        });
        return;
      }
      await this.refresh(tx.id);
      const after = await this.store.get(tx.id);
      if (after?.status === 'pending' && !this.timers.has(tx.id)) {
        const next = Math.min(interval * 1.5, this.options.maxPollIntervalMs ?? 30_000);
        this.schedulePollIn(after, next, run);
      }
    };
    this.schedulePollIn(tx, interval, run);
  }

  private schedulePollIn(tx: Transaction, delay: number, run: () => Promise<void>) {
    const expireAt = Date.parse(tx.expires_at);
    const wait = Math.max(0, Math.min(delay, expireAt - Date.now()));
    const timer = setTimeout(() => void run().catch((e) => this.log.error(String(e))), wait);
    timer.unref?.(); // absent in browsers (the website playground runs the engine)
    this.timers.set(tx.id, timer);
  }

  private clearPoll(id: string) {
    const t = this.timers.get(id);
    if (t) clearTimeout(t);
    this.timers.delete(id);
  }

  private emit(tx: Transaction) {
    const event: PasserelleEvent = {
      id: newId('evt'),
      object: 'event',
      type: `${tx.object}.${tx.status}` as PasserelleEvent['type'],
      created_at: new Date().toISOString(),
      data: tx,
    };
    for (const l of this.listeners) l(event);
    for (const p of this.options.publishers ?? []) p.publish(event);
  }
}

function toRequest(tx: Transaction): ConnectorRequest {
  return { id: tx.id, kind: tx.object, amount: tx.amount, currency: tx.currency, phone: tx.phone, description: tx.description, reference: tx.reference };
}

function checkMetadata(m: unknown) {
  if (m === undefined) return;
  if (typeof m !== 'object' || m === null || Array.isArray(m) || Object.values(m).some((v) => typeof v !== 'string'))
    throw new ApiError(400, 'invalid_request', 'metadata must be an object of strings', 'metadata');
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
