import { createHash } from 'node:crypto';
import type { Connector, ConnectorRequest, ConnectorResult } from '../ports/connector.js';
import { ApiError, ConnectorError } from '../domain/errors.js';
import { newId } from '../domain/ids.js';
import { type Logger, silentLogger } from '../ports/logger.js';
import { detectOperator, normalizePhone } from '../domain/phone.js';
import { MemoryStore } from '../adapters/memory-store.js';
import type { IdempotencyClaim, Store } from '../ports/store.js';
import {
  type CreateRefundInput,
  type CreateTransactionInput,
  DEFAULT_ACCOUNT,
  FINAL_STATUSES,
  OPERATORS,
  type Operator,
  type PasserelleEvent,
  type Transaction,
  type TransactionKind,
  type TransactionStatus,
  type Transition,
  type TransitionSource,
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
  /**
   * After this delay, the operator is asked one last time. If it confirms a final status, that is
   * the outcome; otherwise the transaction becomes `unconfirmed` (ADR 0014). Default: 5 minutes.
   */
  expireAfterMs?: number;
  /**
   * How long an `unconfirmed` transaction keeps being checked with the operator, after its
   * delay. Past it, the transaction stays `unconfirmed` until a manual refresh or reconciliation.
   * Default: 24 hours.
   */
  reconcileWindowMs?: number;
  /**
   * Retries when the operator is temporarily unavailable at creation. Default: 3.
   * Only for connectors that declare `idempotentInitiate`: retrying the others could charge twice.
   */
  initiateRetries?: number;
  initiateRetryDelayMs?: number;
  /**
   * When `initiate` got no answer and the operator does not know the transaction yet, how long
   * to keep asking, from the last attempt, before failing it with `operator_unavailable`. The
   * operator may still be processing the request: failing too early hides a debit. A payout or a
   * refund is also looked for until the end of its delay. Default: 2 minutes.
   */
  unknownOutcomeGraceMs?: number;
}

export type EventListener = (event: PasserelleEvent) => void;

export interface CreateOptions {
  /** Same key and same request: the first transaction is returned, the operator is not called again. */
  idempotencyKey?: string;
  /** The merchant account making the request (ADR 0015). Default: `acct_default`. */
  account?: string;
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
  /** Transactions this engine is checking right now: they have no timer meanwhile. */
  private readonly checking = new Set<string>();
  /** Ids of the transitions whose write reported an error, so whose event may be due, by change of status. */
  private readonly unsure = new Map<string, Set<string>>();
  private readonly listeners = new Set<EventListener>();
  private sweep: NodeJS.Timeout | undefined;
  private closed = false;
  private readonly log: Logger;
  /** The endpoints that every event is queued for. */
  private readonly targets: readonly string[];

  private get expireAfterMs() {
    return this.options.expireAfterMs ?? 300_000;
  }

  constructor(private readonly options: EngineOptions) {
    for (const c of options.connectors) this.connectors.set(c.operator, c);
    this.store = options.store ?? new MemoryStore();
    this.log = options.logger ?? silentLogger;
    this.targets = [...new Set((options.publishers ?? []).flatMap((p) => p.targets ?? []))];
    for (const p of options.publishers ?? []) p.start?.(this.store, this.targets);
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
   * Creates a transaction exactly once per Idempotency-Key. The transaction and its key are
   * stored before the operator is called, so 2 identical requests arriving together cannot both
   * charge, and a request cut by a crash is still followed after a restart (ADR 0019).
   */
  async execute(kind: TransactionKind, input: CreateTransactionInput, options: CreateOptions = {}): Promise<CreateResult> {
    const account = options.account ?? DEFAULT_ACCOUNT;
    if (kind === 'refund') throw new ApiError(400, 'invalid_request', 'Create refunds with refund(paymentId), not execute()');
    const claim = claimOf(options.idempotencyKey, `${kind}:${JSON.stringify(input)}`);
    return (await this.replay(account, claim)) ?? this.initiate(account, kind, input, claim);
  }

  /**
   * Gives money back to the payer of a succeeded payment, in full or in part. The amount is
   * reserved on the payment in the same write that stores the refund, before the operator is
   * called, so concurrent refunds (even from several processes sharing the store) can never
   * return more than was paid.
   */
  async refund(paymentId: string, input: CreateRefundInput = {}, options: CreateOptions = {}): Promise<CreateResult> {
    const account = options.account ?? DEFAULT_ACCOUNT;
    const claim = claimOf(options.idempotencyKey, `refund:${paymentId}:${JSON.stringify(input)}`);
    const earlier = await this.replay(account, claim);
    if (earlier) return earlier;
    try {
      return await this.initiateRefund(account, paymentId, input, claim);
    } catch (err) {
      // What holds the amount may be this same request, received a moment earlier.
      const same = err instanceof ApiError && err.status === 400 ? await this.replay(account, claim) : null;
      if (same) return same;
      throw err;
    }
  }

  /** Refunds of a payment, newest first. With `account`, the payment must belong to it. */
  async listRefunds(paymentId: string, account?: string): Promise<Transaction[]> {
    await this.get(paymentId, account);
    return this.store.listRefunds(paymentId);
  }

  /** The history of a transaction, oldest first (ADR 0014). With `account`, it must belong to it. */
  async listTransitions(id: string, account?: string): Promise<Transition[]> {
    await this.get(id, account);
    return this.store.listTransitions(id);
  }

  /**
   * The transaction an earlier request with the same key created, or `null` if the key is new.
   * Asked before anything is validated: the answer to a retry does not depend on what changed since.
   */
  private async replay(account: string, claim: IdempotencyClaim | undefined): Promise<CreateResult | null> {
    const existing = claim && (await this.store.getIdempotency(account, claim.key));
    if (!existing) return null;
    if (existing.fingerprint !== claim.fingerprint)
      throw new ApiError(409, 'idempotency_conflict', 'This Idempotency-Key was already used with a different request');
    const id = existing.transactionId;
    // In this order: one that stops being sent between the two reads is still found.
    const [sending] = await this.store.listSending(id);
    if (sending) this.watchSender(sending);
    // Followed here too: the server that created it may be gone.
    else if (await this.store.get(id)) return { transaction: await this.follow(id), replayed: true };
    throw stillInProgress();
  }

  /**
   * Resumes the follow-up of open transactions, e.g. after a restart with a persistent store.
   * Requests that were being sent are included, and looked for again every minute: they are taken
   * over if their sender is gone.
   */
  async resume(): Promise<number> {
    if (this.closed) throw new Error('This engine was closed: create a new one');
    // In this order: a request that stops being sent between the two reads is still seen.
    const sending = await this.store.listSending();
    const open = await this.store.listOpen();
    for (const tx of open) this.schedulePoll(tx, OTHERS_LATE_MS);
    for (const tx of sending) this.watchSender(tx);
    this.scheduleSweep();
    return new Set([...open, ...sending].map((tx) => tx.id)).size;
  }

  /** Another server may die later, and never restart: looks for what it was sending or following. */
  private scheduleSweep(fullReadAt = 0) {
    clearTimeout(this.sweep);
    if (this.closed) return;
    const sweep = setTimeout(async () => {
      try {
        this.lookAfterOthers(await this.store.listOpen());
        const startedAt = Date.now();
        if (startedAt >= fullReadAt) {
          for (const tx of await this.store.listSending()) this.watchSender(tx);
          // The store may read a whole table for this, so a slow one is asked less often: 1% of the time.
          fullReadAt = Date.now() + Math.min(100 * (Date.now() - startedAt), MAX_FULL_READ_MS);
        }
      } catch (err) {
        this.log.warn(`could not look for the transactions of other servers: ${err}`);
      }
      if (this.sweep === sweep) this.scheduleSweep(fullReadAt);
    }, SWEEP_MS);
    sweep.unref?.();
    this.sweep = sweep;
  }

  /**
   * Nothing says which server follows a transaction, nor whether it is still alive. So this one
   * checks each transaction it does not follow once per sweep, spread over a minute for the
   * operator's sake.
   */
  private lookAfterOthers(open: Transaction[]) {
    const others = open.filter((tx) => {
      const followedHere = this.timers.has(tx.id) || this.checking.has(tx.id);
      return !followedHere && (tx.status === 'pending' || Date.now() < this.followUntil(tx));
    });
    for (const [i, { id }] of others.entries())
      this.wake(`look ${id}`, (i / others.length) * SWEEP_MS, () =>
        this.checkOnce(id, OTHERS_LATE_MS).catch((err) => this.log.warn(`${id}: ${err}`)),
      );
  }

  private async initiate(
    account: string,
    kind: TransactionKind,
    input: CreateTransactionInput,
    claim: IdempotencyClaim | undefined,
  ): Promise<CreateResult> {
    const { connector, phone } = this.validate(kind, input);
    const now = new Date();
    const tx: Transaction = {
      id: newId(kind === 'payment' ? 'pay' : 'po'),
      object: kind,
      account_id: account,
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
    return this.send(tx, connector, toRequest(tx), claim);
  }

  private async initiateRefund(
    account: string,
    paymentId: string,
    input: CreateRefundInput,
    claim: IdempotencyClaim | undefined,
  ): Promise<CreateResult> {
    if (!input || typeof input !== 'object') throw new ApiError(400, 'invalid_request', 'Body must be a JSON object');
    const payment = await this.get(paymentId, account);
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
    // Refused early here; `saveSending` decides, in case another refund is made at the same time.
    if (amount > left)
      throw new ApiError(400, 'invalid_request', `amount is more than what is left to refund (${left})`, 'amount');

    const now = new Date();
    const tx: Transaction = {
      id: newId('re'),
      object: 'refund',
      account_id: payment.account_id,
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
    return this.send(tx, connector, { ...toRequest(tx), paymentOperatorReference: payment.operator_reference ?? '' }, claim);
  }

  /**
   * Stores the transaction as `sending`, calls the operator, then makes it visible or, if the
   * operator refused it, forgets it. While the operator is called, a sign of life every few
   * seconds tells the other servers to leave it alone. If this process dies, another one takes the
   * transaction over (see `watchSender`): it may have moved money.
   */
  private async send(
    tx: Transaction,
    connector: Connector,
    request: ConnectorRequest,
    claim: IdempotencyClaim | undefined,
  ): Promise<CreateResult> {
    const notSent = async (err: unknown): Promise<never> => {
      // A write that reported an error may have gone through, or go through in a moment: undo it.
      const undo = () => this.store.discardSending(tx, claim?.key).catch(() => false);
      if (!(await undo())) setTimeout(undo, SIGN_OF_LIFE_MS).unref?.();
      throw err;
    };
    const outcome = await this.store.saveSending(tx, claim).catch(notSent);
    if (outcome === 'amount_unavailable')
      throw new ApiError(400, 'invalid_request', 'amount is more than what is left to refund', 'amount');
    if (outcome === 'key_used') {
      const earlier = await this.replay(tx.account_id, claim);
      if (earlier) return earlier;
      throw stillInProgress();
    }
    // The merchant did not wait that long, and may have paid again with another key.
    if (Date.now() >= Date.parse(tx.expires_at)) await notSent(new Error(`${tx.object} ${tx.id}: stored after its delay, so not sent`));

    const signOfLife = setInterval(() => {
      this.store.touchSending(tx.id, new Date().toISOString()).catch((err) => this.log.warn(`${tx.id}: ${err}`));
    }, SIGN_OF_LIFE_MS);
    signOfLife.unref?.();
    const answer = await this.initiateWithRetry(connector, request);
    clearInterval(signOfLife);
    try {
      const transaction = await this.settle(tx, answer, claim);
      if (transaction) return { transaction, replayed: false };
    } catch (err) {
      this.log.error(`${tx.object} ${tx.id}: the operator's answer could not be stored, trying again: ${err}`);
      this.settleLater(tx, answer, claim);
      throw err;
    }
    throw answer; // refused, and nothing is left of it
  }

  /**
   * Stores what the operator answered (see `initiateWithRetry`). Safe to run again after an error,
   * whatever was written before it. Returns `null` if the request was refused and forgotten.
   */
  private async settle(tx: Transaction, answer: ConnectorResult | ApiError | null, claim: IdempotencyClaim | undefined): Promise<Transaction | null> {
    let late = OTHERS_LATE_MS; // unless it is still ours
    if (answer instanceof ApiError) {
      if (await this.store.discardSending(tx, claim?.key)) return null;
      // Taken over meanwhile, so the merchant may have seen it: it exists, and it failed.
      const seen = await this.store.get(tx.id);
      if (seen && !seen.operator_reference)
        await this.apply(seen, { operatorReference: '', status: 'failed', failureCode: 'operator_error', failureMessage: answer.message }, 'operator');
    } else {
      // Without an answer, recover() waits from the last attempt.
      const sent: Transaction = answer ? withOperator(tx, answer) : { ...tx, updated_at: new Date().toISOString() };
      if (await this.store.saveIfStatus(sent, 'sending', transition(sent, null, 'api'))) {
        late = 0;
        this.log.info(`${tx.object} ${tx.id} created: ${tx.amount} ${tx.currency} via ${this.connectors.get(tx.operator)?.name}`);
        if (answer) await this.apply(sent, answer, 'operator');
      } else if (answer) await this.answerAfterTakeOver(tx.id, answer);
    }
    if (!(await this.store.get(tx.id))) {
      if (answer instanceof ApiError) return null;
      // The database lost it, e.g. a failover to a replica that was late. The operator has it all the same.
      let outcome = await this.store.saveSending(tx, claim);
      if (outcome === 'key_used') outcome = await this.store.saveSending(tx); // a retry took the key meanwhile
      if (outcome !== 'saved') throw new Error(`no longer in the store (${outcome}), operator reference: ${answer?.operatorReference}`);
      return this.settle(tx, answer, claim);
    }
    this.clearPoll(tx.id); // a `resume()` during the call may be watching it
    return this.follow(tx.id, late);
  }

  /** The store failed once the operator had answered. The answer is only here: tries until it is stored. */
  private settleLater(tx: Transaction, answer: ConnectorResult | ApiError | null, claim: IdempotencyClaim | undefined) {
    this.wake(tx.id, SIGN_OF_LIFE_MS, () =>
      this.settle(tx, answer, claim).catch((err) => {
        this.log.warn(`${tx.object} ${tx.id}: the operator's answer is still not stored: ${err}`);
        this.settleLater(tx, answer, claim);
      }),
    );
  }

  /** This process was believed dead, and the operator's answer arrives after all. */
  private async answerAfterTakeOver(id: string, answer: ConnectorResult): Promise<void> {
    const tx = await this.store.get(id);
    if (!tx) return;
    if (FINAL_STATUSES.includes(tx.status)) {
      if (tx.status !== 'succeeded' && tx.status !== answer.status)
        this.log.error(`${tx.object} ${id} is ${tx.status}, but the operator accepted it: ${answer.operatorReference}`);
      return;
    }
    const known: Transaction = { ...withOperator(tx, answer), updated_at: new Date().toISOString() };
    if (await this.store.saveIfStatus(known, tx.status)) return this.apply(known, answer, 'operator');
    return this.answerAfterTakeOver(id, answer); // its status moved in between
  }

  /**
   * Looks at a request being sent after a while, and takes it over if its sender gave no sign of
   * life in between. It only checks that the sign changed: two servers never compare their clocks.
   */
  private watchSender(tx: Transaction) {
    if (this.timers.has(tx.id)) return;
    this.wake(tx.id, SENDER_SILENT_MS, async () => {
      try {
        const [now] = await this.store.listSending(tx.id);
        if (now?.updated_at === tx.updated_at) await this.takeOver(now);
        else if (now) this.watchSender(now);
        // Otherwise it was refused, or its sender made it visible: see `lookAfterOthers`.
      } catch (err) {
        this.log.warn(`${tx.id}: ${err}`);
        this.watchSender(tx);
      }
    });
  }

  /**
   * Makes visible a request whose sender died before the operator's answer was stored: the operator
   * may have it. It then goes on like any lost answer (see `recover`), even long after its delay.
   */
  private async takeOver(tx: Transaction) {
    const next: Transaction = { ...tx, updated_at: new Date().toISOString() };
    if (await this.store.saveIfStatus(next, 'sending', transition(next, null, 'recovery')))
      this.log.warn(`${tx.object} ${tx.id}: its sender stopped before the answer, the outcome will be confirmed with the operator`);
    const stored = await this.store.get(tx.id);
    if (stored) this.schedulePoll(stored, OTHERS_LATE_MS);
  }

  /** Reads a transaction. With `account`, one that belongs to another account is not found. */
  async get(id: string, account?: string): Promise<Transaction> {
    const tx = await this.store.get(id);
    if (!tx || (account !== undefined && tx.account_id !== account)) throw new ApiError(404, 'not_found', `No transaction with id ${id}`);
    return tx;
  }

  list(kind: TransactionKind, limit = 20, account: string = DEFAULT_ACCOUNT): Promise<Transaction[]> {
    return this.store.list(account, kind, Math.min(Math.max(limit, 1), 100));
  }

  /**
   * Asks the operator for the latest status right now. Works on `unconfirmed` transactions too,
   * including after the reconciliation window, which is how a person settles one by hand.
   */
  async refresh(id: string, account?: string): Promise<Transaction> {
    const tx = await this.get(id, account);
    if (FINAL_STATUSES.includes(tx.status)) return tx;
    await this.check(tx, 'manual', OTHERS_LATE_MS);
    return this.follow(id);
  }

  /**
   * Stops every follow-up, for good: what is still open is followed again by `resume()` at the next start.
   * Resolves once no event is being sent: close the store after.
   */
  close(): Promise<unknown> {
    this.closed = true;
    clearTimeout(this.sweep);
    this.sweep = undefined;
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
    return Promise.all((this.options.publishers ?? []).map((p) => p.close?.()));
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

  /** One status check with the operator. Errors are logged: the next check will try again. For `late`, see `checkOnce`. */
  private async check(tx: Transaction, source: TransitionSource, late: number) {
    const connector = this.connectors.get(tx.operator);
    // A sandbox knows nothing of a real payment that another server made, and would have it fail.
    if (!connector || connector.livemode !== tx.livemode) return;
    try {
      if (tx.operator_reference) await this.apply(tx, await connector.getStatus(toRequest(tx), tx.operator_reference), source);
      else await this.recover(tx, connector, late);
    } catch (err) {
      this.log.warn(`status check failed for ${tx.id}: ${err instanceof Error ? err.message : err}`);
    }
  }

  /** Returns the transaction as stored, and makes sure an open one is being followed. */
  private async follow(id: string, late = OTHERS_LATE_MS): Promise<Transaction> {
    const tx = (await this.store.get(id))!;
    // A check that is running goes on by itself, unless it is only a look at what another server sent.
    const followed = this.timers.has(id) || (late > 0 && this.checking.has(id));
    if (!FINAL_STATUSES.includes(tx.status) && !followed && Date.now() < this.followUntil(tx)) this.schedulePoll(tx, late);
    return tx;
  }

  /** Past this time, an open transaction is no longer checked automatically. */
  private followUntil(tx: Transaction) {
    return Date.parse(tx.expires_at) + (this.options.reconcileWindowMs ?? 86_400_000);
  }

  /**
   * `initiate` got no answer, so we do not know whether the operator has the transaction.
   * If the connector can, asks it by our own id: found, the transaction goes on normally; still
   * unknown when asked `unknownOutcomeGraceMs` after the last attempt (and, for a payout or a
   * refund, at the end of its delay), it fails with `operator_unavailable`. A connector that cannot look a request up leaves the transaction
   * open: at its delay it becomes `unconfirmed`.
   */
  private async recover(tx: Transaction, connector: Connector, late: number) {
    if (!connector.findByRequestId) return;
    const askedAt = Date.now() - late;
    const found = await connector.findByRequestId(toRequest(tx));
    if (found) {
      const known: Transaction = { ...withOperator(tx, found), updated_at: new Date().toISOString() };
      if (!(await this.store.saveIfStatus(known, tx.status))) return;
      this.log.info(`${tx.object} ${tx.id} found at ${connector.name} after a lost answer`);
      await this.apply(known, found, 'recovery');
      return;
    }
    if (askedAt - Date.parse(tx.updated_at) < (this.options.unknownOutcomeGraceMs ?? 120_000)) return;
    // Nobody waits at a checkout for a payout or a refund, and a false failure makes the merchant send it twice.
    if (tx.object !== 'payment' && askedAt < Date.parse(tx.expires_at)) return;
    // Another lookup may have found it while this one was waiting for its answer.
    if ((await this.store.get(tx.id))?.operator_reference) return;
    await this.apply(
      tx,
      {
        operatorReference: '',
        status: 'failed',
        failureCode: 'operator_unavailable',
        failureMessage: 'The operator has no record of this request',
      },
      'recovery',
    );
  }

  /**
   * Calls `initiate`, retrying when that is safe. Returns what the operator answered, the error for
   * the merchant if it certainly has nothing, or `null` if nobody knows (see `recover`).
   */
  private async initiateWithRetry(connector: Connector, request: ConnectorRequest): Promise<ConnectorResult | ApiError | null> {
    const retries = connector.idempotentInitiate ? (this.options.initiateRetries ?? 3) : 0;
    const baseDelay = this.options.initiateRetryDelayMs ?? 500;
    // Once any attempt may have reached the operator, a later error (a 401, a 409 for a reference
    // it already has) does not prove nothing moved.
    let maybeReceived = false;
    for (let attempt = 0; ; attempt++) {
      try {
        return await connector.initiate(request);
      } catch (err) {
        // Any other error says nothing about the operator, e.g. an accepted request whose answer was cut.
        if (!(err instanceof ConnectorError) || err.maybeReceived) maybeReceived = true;
        const retryable = err instanceof ConnectorError && err.retryable;
        if (!retryable || attempt >= retries) {
          const message = err instanceof Error ? err.message : String(err);
          if (maybeReceived) {
            // The operator may have the request: failing now could hide a debit (ADR 0014).
            this.log.warn(`${connector.name}: no answer (${message}), the outcome will be confirmed with the operator`);
            return null;
          }
          return new ApiError(502, 'operator_error', `${connector.name}: ${message}`);
        }
        const delay = baseDelay * 2 ** attempt;
        this.log.warn(`${connector.name} unavailable (${(err as Error).message}), retry ${attempt + 1}/${retries} in ${delay}ms`);
        await sleep(delay);
        // Frozen or cut from the store, this process may have been believed dead: another one is settling it.
        if (!(await this.store.touchSending(request.id, new Date().toISOString()).catch(() => false))) return null;
      }
    }
  }

  /**
   * Moves a transaction to the final status the operator reported. The store's compare and set
   * guarantees one final event per transaction, even if a poll, a refresh and the timer race
   * each other, or several processes share the store. The transition is written in the same step.
   */
  private async apply(tx: Transaction, result: ConnectorResult, source: TransitionSource) {
    if (FINAL_STATUSES.includes(tx.status) || !FINAL_STATUSES.includes(result.status)) return;
    const next: Transaction = {
      ...tx,
      status: result.status,
      failure_code: result.failureCode ?? null,
      failure_message: result.failureMessage ?? null,
      next_action: null,
      updated_at: new Date().toISOString(),
    };
    await this.move(next, transition(next, tx.status, source));
  }

  /**
   * The delay passed and the operator has not confirmed a final status: the money may or may not
   * have moved. Says so (`unconfirmed`, one event) instead of guessing `expired` (ADR 0014).
   */
  private async markUnconfirmed(tx: Transaction) {
    const next: Transaction = {
      ...tx,
      status: 'unconfirmed',
      failure_code: null,
      failure_message: 'The operator has not confirmed the outcome yet',
      next_action: null,
      updated_at: new Date().toISOString(),
    };
    await this.move(next, transition(next, 'pending', 'timer'));
  }

  /** Writes a change of status, if nobody moved the transaction meanwhile, and sends its event. */
  private async move(next: Transaction, change: Transition) {
    try {
      if (!(await this.store.saveIfStatus(next, change.from!, change, { eventId: eventId(change), type: eventType(next), targets: this.targets }))) return;
    } catch (err) {
      const key = `${next.id} ${change.from} ${next.status}`;
      this.unsure.set(key, (this.unsure.get(key) ?? new Set()).add(change.id));
      this.tellIfWritten(key, next, change.from);
      throw err;
    }
    this.moved(next, change);
  }

  /** With `late`, publishers with `targets` are left out: their queue has told the event already, or will. */
  private moved(next: Transaction, change: Transition, late = false) {
    if (next.status === 'unconfirmed') this.log.warn(`${next.object} ${next.id} unconfirmed: the operator has not confirmed the outcome`);
    else this.log.info(`${next.object} ${next.id} ${change.from} -> ${next.status}${next.failure_code ? ` (${next.failure_code})` : ''}`);
    this.emit(next, change, late);
  }

  /**
   * A write that reported an error may have gone through, or go through in a moment. The next check
   * would then find a final status and nothing left to do, and the merchant would never be told.
   * So this looks in the log every few seconds for a transition that only such a write can have
   * stored, until it is there, or another one from the same status is: a status is left only once.
   */
  private tellIfWritten(key: string, next: Transaction, from: TransactionStatus | null) {
    this.wake(key, SIGN_OF_LIFE_MS, async () => {
      const stored = await this.store.listTransitions(next.id).catch(() => []);
      const ours = stored.find((t) => this.unsure.get(key)?.has(t.id));
      if (!ours && !stored.some((t) => t.from === from)) return this.tellIfWritten(key, next, from);
      this.unsure.delete(key);
      if (!ours) return;
      // `next` is the last attempt, and an earlier one may be stored. If the status moved since, it is close enough.
      const now = await this.store.get(next.id).catch(() => null);
      this.moved(now?.status === ours.to ? now : { ...next, failure_code: ours.failure_code, updated_at: ours.created_at }, ours, true);
    });
  }

  /**
   * One check of an open transaction, which becomes `unconfirmed` if its delay has passed. Returns
   * it if it still has to be followed. With `late`, it decides what depends on the time as if the
   * clock were that late: dates come from the clock of the server that sent the transaction, which
   * decides first if it is alive.
   */
  private async checkOnce(id: string, late: number): Promise<Transaction | null> {
    this.checking.add(id);
    try {
      return await this.checkNow(id, late);
    } finally {
      this.checking.delete(id);
    }
  }

  private async checkNow(id: string, late: number): Promise<Transaction | null> {
    const current = await this.store.get(id);
    if (!current || FINAL_STATUSES.includes(current.status)) return null;
    const over = () => Date.now() - late >= Date.parse(current.expires_at);
    await this.check(current, current.status === 'pending' && over() ? 'timer' : 'operator', late);
    let after = await this.store.get(id);
    if (!after || FINAL_STATUSES.includes(after.status) || this.timers.has(id)) return null;
    if (after.status === 'pending' && over()) {
      await this.markUnconfirmed(after);
      after = await this.store.get(id);
      // `settleLater` may have set its timer meanwhile: it holds the operator's answer.
      if (!after || FINAL_STATUSES.includes(after.status) || this.timers.has(id)) return null;
    }
    return after;
  }

  /**
   * Follows an open transaction: checks with the operator, slower and slower. At the delay, a
   * `pending` one gets a last check and becomes `unconfirmed` if still open. An `unconfirmed`
   * one keeps being checked until the reconciliation window closes.
   */
  private schedulePoll(tx: Transaction, late: number) {
    if (this.timers.has(tx.id)) return;
    let interval = this.options.pollIntervalMs ?? 1_000;
    const maxInterval = this.options.maxPollIntervalMs ?? 30_000;
    const run = async () => {
      const after = await this.checkOnce(tx.id, late);
      if (!after) return;
      if (after.status !== 'pending' && Date.now() >= this.followUntil(after)) {
        this.log.warn(`${after.object} ${after.id} is still ${after.status}: reconcile it with the operator, then refresh it`);
        return;
      }
      interval = Math.min(interval * 1.5, maxInterval);
      this.schedulePollIn(after, after.status === 'unconfirmed' ? maxInterval : interval, late, run);
    };
    this.schedulePollIn(tx, tx.status === 'unconfirmed' ? maxInterval : interval, late, run);
  }

  private schedulePollIn(tx: Transaction, delay: number, late: number, run: () => Promise<void>) {
    // A pending transaction is checked right at its delay, so it never stays pending past it.
    const left = Date.parse(tx.expires_at) + late - Date.now();
    const wait = tx.status === 'pending' ? Math.max(0, Math.min(delay, left)) : delay;
    const orLater = async (): Promise<void> => {
      try {
        await run();
      } catch (err) {
        // The store did not answer. Without another check, nobody would follow it until a restart.
        this.log.error(`${tx.id}: ${err}`);
        if (!this.timers.has(tx.id)) this.wake(tx.id, this.options.maxPollIntervalMs ?? 30_000, orLater);
      }
    };
    this.wake(tx.id, wait, orLater);
  }

  /** Sets the timer of a transaction, or of what `id` names. It has only one, and none once the engine is closed. */
  private wake(id: string, ms: number, action: () => Promise<unknown>) {
    this.clearPoll(id);
    if (this.closed) return;
    const timer = setTimeout(() => {
      this.timers.delete(id);
      void action();
    }, ms);
    timer.unref?.(); // absent in browsers (the website playground runs the engine)
    this.timers.set(id, timer);
  }

  private clearPoll(id: string) {
    const t = this.timers.get(id);
    if (t) clearTimeout(t);
    this.timers.delete(id);
  }

  private emit(tx: Transaction, change: Transition, late: boolean) {
    const event: PasserelleEvent = {
      id: eventId(change),
      object: 'event',
      type: eventType(tx),
      created_at: tx.updated_at, // when it changed, even if it could only be told later
      data: tx,
    };
    // One that throws must not keep the event from the others: it is sent only once.
    const publishers = (this.options.publishers ?? []).filter((p) => !late || !p.targets?.length);
    for (const tell of [...this.listeners, ...publishers.map((p) => (e: PasserelleEvent) => p.publish(e))])
      try {
        tell(event);
      } catch (err) {
        this.log.error(`${event.type} ${tx.id}: an event listener failed: ${err}`);
      }
  }
}

/** While it waits for the operator, a server says this often that it is alive. */
const SIGN_OF_LIFE_MS = 5_000;
/** Without a new sign of life for this long, another server settles the request. It never sends it again. */
const SENDER_SILENT_MS = 30_000;
const SWEEP_MS = 60_000;
/** What depends on the time, a server decides this much later for a transaction it did not send. */
const OTHERS_LATE_MS = 120_000;
/** One slow answer of the store must not put the next full read off for hours. */
const MAX_FULL_READ_MS = 600_000;

const stillInProgress = () =>
  new ApiError(409, 'idempotency_conflict', 'A request with this Idempotency-Key is still in progress. Retry in a moment.');

function claimOf(key: string | undefined, request: string): IdempotencyClaim | undefined {
  if (key === undefined) return undefined;
  if (key.length === 0 || key.length > 255) throw new ApiError(400, 'invalid_request', 'Idempotency-Key must be 1 to 255 characters');
  return { key, fingerprint: createHash('sha256').update(request).digest('hex') };
}

function withOperator(tx: Transaction, result: ConnectorResult): Transaction {
  return {
    ...tx,
    operator_reference: result.operatorReference,
    next_action: result.redirectUrl ? { type: 'redirect', url: result.redirectUrl } : tx.next_action,
  };
}

/** One change of status, one event: whoever tells it, and whenever, its id is the same. */
const eventId = (change: Transition) => change.id.replace(/^tr_/, 'evt_');
const eventType = (tx: Transaction) => `${tx.object}.${tx.status}` as PasserelleEvent['type'];

function transition(tx: Transaction, from: TransactionStatus | null, source: TransitionSource): Transition {
  return {
    id: newId('tr'),
    object: 'transition',
    transaction_id: tx.id,
    account_id: tx.account_id,
    from,
    to: tx.status,
    source,
    failure_code: tx.failure_code,
    created_at: tx.updated_at,
  };
}

function toRequest(tx: Transaction): ConnectorRequest {
  return {
    id: tx.id,
    kind: tx.object,
    amount: tx.amount,
    currency: tx.currency,
    phone: tx.phone,
    description: tx.description,
    reference: tx.reference,
    expiresAt: tx.expires_at,
  };
}

function checkMetadata(m: unknown) {
  if (m === undefined) return;
  if (typeof m !== 'object' || m === null || Array.isArray(m) || Object.values(m).some((v) => typeof v !== 'string'))
    throw new ApiError(400, 'invalid_request', 'metadata must be an object of strings', 'metadata');
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
