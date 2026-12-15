import type { Connector, ConnectorRequest, ConnectorResult } from './connector.js';
import { ApiError, ConnectorError } from './errors.js';
import { newId } from './ids.js';
import { type Logger, silentLogger } from './logger.js';
import { detectOperator, normalizePhone } from './phone.js';
import { MemoryStore, type Store } from './store.js';
import {
  type CreateTransactionInput,
  FINAL_STATUSES,
  OPERATORS,
  type Operator,
  type PasserelleEvent,
  type Transaction,
  type TransactionKind,
} from './types.js';
import type { WebhookDispatcher } from './webhooks.js';

export interface EngineOptions {
  connectors: Connector[];
  store?: Store;
  webhooks?: WebhookDispatcher;
  logger?: Logger;
  /** First status check after this delay, then grows by 1.5x up to `maxPollIntervalMs`. */
  pollIntervalMs?: number;
  maxPollIntervalMs?: number;
  /** A transaction still pending after this delay is marked `expired`. Default: 5 minutes. */
  expireAfterMs?: number;
  /** Retries when the operator is temporarily unavailable at creation. Default: 3. */
  initiateRetries?: number;
  initiateRetryDelayMs?: number;
}

export type EventListener = (event: PasserelleEvent) => void;

/**
 * The orchestrator: validates requests, routes them to the right connector, follows each
 * transaction until a final status, and emits normalized events.
 */
export class Engine {
  readonly store: Store;
  private readonly connectors = new Map<Operator, Connector>();
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly listeners = new Set<EventListener>();
  private readonly log: Logger;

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

  async create(kind: TransactionKind, input: CreateTransactionInput): Promise<Transaction> {
    const { connector, phone } = this.validate(kind, input);
    const now = new Date().toISOString();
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
      next_action: null,
      livemode: connector.livemode,
      created_at: now,
      updated_at: now,
    };

    const result = await this.initiateWithRetry(connector, toRequest(tx));
    tx.operator_reference = result.operatorReference;
    if (result.redirectUrl) tx.next_action = { type: 'redirect', url: result.redirectUrl };
    await this.store.save(tx);
    this.log.info(`${kind} ${tx.id} created: ${tx.amount} ${tx.currency} via ${connector.name}`);
    await this.apply(tx, result);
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
    if (FINAL_STATUSES.includes(tx.status) || !tx.operator_reference) return tx;
    const connector = this.connectors.get(tx.operator);
    if (!connector) return tx;
    try {
      const result = await connector.getStatus(toRequest(tx), tx.operator_reference);
      await this.apply(tx, result);
    } catch (err) {
      this.log.warn(`status check failed for ${tx.id}: ${err instanceof Error ? err.message : err}`);
    }
    return this.get(id);
  }

  close() {
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
    this.options.webhooks?.close();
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
    if (input.metadata !== undefined) {
      const m = input.metadata;
      if (typeof m !== 'object' || m === null || Array.isArray(m) || Object.values(m).some((v) => typeof v !== 'string'))
        throw new ApiError(400, 'invalid_request', 'metadata must be an object of strings', 'metadata');
    }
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

  private async initiateWithRetry(connector: Connector, request: ConnectorRequest): Promise<ConnectorResult> {
    const retries = this.options.initiateRetries ?? 3;
    const baseDelay = this.options.initiateRetryDelayMs ?? 500;
    for (let attempt = 0; ; attempt++) {
      try {
        return await connector.initiate(request);
      } catch (err) {
        const retryable = err instanceof ConnectorError && err.retryable;
        if (!retryable || attempt >= retries) {
          const message = err instanceof Error ? err.message : String(err);
          throw new ApiError(502, 'operator_error', `${connector.name}: ${message}`);
        }
        const delay = baseDelay * 2 ** attempt;
        this.log.warn(`${connector.name} unavailable (${(err as Error).message}), retry ${attempt + 1}/${retries} in ${delay}ms`);
        await sleep(delay);
      }
    }
  }

  private async apply(tx: Transaction, result: ConnectorResult) {
    const previous = tx.status;
    if (result.status !== previous) {
      tx.status = result.status;
      tx.failure_code = result.failureCode ?? null;
      tx.failure_message = result.failureMessage ?? null;
      tx.updated_at = new Date().toISOString();
      if (tx.status !== 'pending') tx.next_action = null;
      await this.store.save(tx);
    }
    if (tx.status === 'pending') {
      this.schedulePoll(tx);
    } else if (previous === 'pending') {
      this.clearPoll(tx.id);
      this.log.info(`${tx.object} ${tx.id} ${tx.status}${tx.failure_code ? ` (${tx.failure_code})` : ''}`);
      const event = this.emit(tx);
      if (result.testHints?.duplicateWebhook && !tx.livemode) setTimeout(() => this.deliver(event), 300).unref();
    }
  }

  private schedulePoll(tx: Transaction, interval = this.options.pollIntervalMs ?? 1_000) {
    if (this.timers.has(tx.id)) return;
    const expireAt = Date.parse(tx.created_at) + (this.options.expireAfterMs ?? 300_000);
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
    const expireAt = Date.parse(tx.created_at) + (this.options.expireAfterMs ?? 300_000);
    const wait = Math.max(0, Math.min(delay, expireAt - Date.now()));
    const timer = setTimeout(() => void run().catch((e) => this.log.error(String(e))), wait);
    timer.unref();
    this.timers.set(tx.id, timer);
  }

  private clearPoll(id: string) {
    const t = this.timers.get(id);
    if (t) clearTimeout(t);
    this.timers.delete(id);
  }

  private emit(tx: Transaction): PasserelleEvent {
    const event: PasserelleEvent = {
      id: newId('evt'),
      object: 'event',
      type: `${tx.object}.${tx.status}` as PasserelleEvent['type'],
      created_at: new Date().toISOString(),
      data: tx,
    };
    this.deliver(event);
    return event;
  }

  private deliver(event: PasserelleEvent) {
    for (const l of this.listeners) l(event);
    this.options.webhooks?.dispatch(event);
  }
}

function toRequest(tx: Transaction): ConnectorRequest {
  return { id: tx.id, kind: tx.object, amount: tx.amount, currency: tx.currency, phone: tx.phone, description: tx.description, reference: tx.reference };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
