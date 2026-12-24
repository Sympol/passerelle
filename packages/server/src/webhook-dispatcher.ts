import { createHash } from 'node:crypto';
import { type Delivery, DELIVERY_LEASE_MS, type EventPublisher, type Logger, type PasserelleEvent, type Store, signPayload, type Transaction } from '@nativia/passerelle-core';

export interface WebhookEndpoint {
  url: string;
  secret: string;
}

export interface DeliveryAttempt {
  event_id: string;
  event_type: string;
  url: string;
  attempt: number;
  status: number | null;
  error: string | null;
  at: string;
}

export interface WebhookOptions {
  endpoints: WebhookEndpoint[];
  /** Delays between attempts, in ms, a day at most each. Default: 1s, 5s, 30s, 2min, then every 10min for 72 hours. */
  retryDelaysMs?: number[];
  /** How long an endpoint has to answer. Default 10s, 25s at most. */
  timeoutMs?: number;
  logger?: Logger;
}

/** How often each server looks for the events that are due: those to try again, and those of a server that died. */
const LOOK_MS = 5_000;
/** For each endpoint, a server tries at most this many of them at once. New events do not count: they go at once. */
const AT_ONCE = 20;
/** A try must end before the lease of its event does, or another server would try it too. */
const LONGEST_TRY_MS = DELIVERY_LEASE_MS - 5_000;
const RETRY_DELAYS_MS = [1_000, 5_000, 30_000, 120_000, ...Array<number>(432).fill(600_000)];

/**
 * Sends signed events to your endpoints, again when the answer is not a 2xx or does not come, for 72 hours.
 * An event waits in the engine's store until an endpoint accepts it, so any server that shares the store goes on
 * after a crash or a restart. It can arrive more than once (ADR 0016).
 */
export class WebhookDispatcher implements EventPublisher {
  readonly deliveries: DeliveryAttempt[] = [];
  /** The names of the endpoints in the store. An event only ever goes to the one it was queued for. */
  readonly targets: readonly string[];
  private readonly byTarget: ReadonlyMap<string, WebhookEndpoint>;
  private readonly retryDelays: number[];
  /** For each endpoint, the events being tried again. */
  private readonly retrying = new Map<string, number>();
  /** The reads of the store in progress, and since when. */
  private readonly reading = new Map<string, number>();
  private readonly inFlight = new Set<Promise<void>>();
  private store?: Store;
  private storeFailed = false;
  private look?: NodeJS.Timeout;
  private closed = false;

  constructor(private readonly options: WebhookOptions) {
    this.retryDelays = options.retryDelaysMs ?? RETRY_DELAYS_MS;
    if (options.timeoutMs && options.timeoutMs > LONGEST_TRY_MS) options.logger?.warn(`webhooks: an endpoint has ${LONGEST_TRY_MS / 1000}s at most to answer, not ${options.timeoutMs / 1000}s`);
    this.byTarget = new Map(options.endpoints.map((e) => [hash(e.url), e]));
    this.targets = [...this.byTarget.keys()];
  }

  get endpoints() {
    return this.options.endpoints;
  }

  start(store: Store, queued: readonly string[]) {
    if (this.store) throw new Error('This dispatcher already belongs to an Engine: create one for each');
    // Behind a wrapper that does not give its `targets`, nothing is queued: events wait in memory, as without an engine.
    if (this.targets.some((target) => !queued.includes(target))) return;
    this.store = store;
    this.look = setInterval(() => {
      for (const target of this.targets) void this.take(target);
    }, LOOK_MS);
    this.look.unref();
    store.countOtherDeliveries(queued).then(
      (n) => n && this.options.logger?.warn(`${n} webhook(s) wait for an address that is no longer configured: they are not sent, unless it is configured again`),
      () => {}, // the next look says that the store cannot be read
    );
  }

  publish(event: PasserelleEvent): void {
    if (this.closed) return; // it waits in the store
    for (const target of this.targets) void this.send({ eventId: event.id, target, transactionId: event.data.id, type: event.type, attempt: 1 }, event);
  }

  /** Tries the events that are due, one batch at a time, and goes on at once while batches come back full. */
  private async take(target: string) {
    const free = AT_ONCE - (this.retrying.get(target) ?? 0);
    if (!this.store || free <= 0) return;
    const since = performance.now();
    await this.read(target, async () => {
      const due = await this.store!.takeDeliveries(target, free);
      // Their lease already runs: a try gets what is left of it. Without 5 seconds, or once closed, they are taken again after it.
      const left = Math.floor(LONGEST_TRY_MS - (performance.now() - since));
      if (this.closed || left < 5_000) return;
      this.retrying.set(target, (this.retrying.get(target) ?? 0) + due.length);
      for (const { delivery, tx } of due)
        void this.sendAgain(delivery, tx, left).then(() => {
          this.retrying.set(target, this.retrying.get(target)! - 1);
          if (due.length === free) void this.take(target);
        });
    });
  }

  /** One read at a time for each `key`. One that never comes back holds the next ones for the time of a lease. */
  private async read(key: string, work: () => Promise<void>) {
    const now = performance.now();
    if (this.closed || now - (this.reading.get(key) ?? -Infinity) < DELIVERY_LEASE_MS) return;
    this.reading.set(key, now);
    try {
      await work();
      this.storeFailed = false;
    } catch (err) {
      if (!this.storeFailed) this.options.logger?.warn(`webhooks: the events that wait cannot be read, trying again every ${LOOK_MS / 1000}s: ${err}`);
      this.storeFailed = true;
    } finally {
      if (this.reading.get(key) === now) this.reading.delete(key);
    }
  }

  private sendAgain(d: Delivery, tx: Transaction | null, left: number) {
    // The transaction moved on, and its next event tells it: this one could arrive last and mislead the receiver.
    if (!tx || d.type !== `${tx.object}.${tx.status}`) return this.end(d, null);
    return this.send(d, { id: d.eventId, object: 'event', type: d.type, created_at: tx.updated_at, data: tx }, left);
  }

  private send(d: Delivery, event: PasserelleEvent, left = LONGEST_TRY_MS) {
    const attempt = this.attempt(d, event, left).finally(() => this.inFlight.delete(attempt));
    this.inFlight.add(attempt);
    return attempt;
  }

  private async attempt(d: Delivery, event: PasserelleEvent, left: number) {
    const endpoint = this.byTarget.get(d.target)!;
    const attempt = d.attempt;
    const body = JSON.stringify(event);
    let status: number | null = null;
    let error: string | null = null;
    try {
      const { res, redirect } = await post(endpoint.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'user-agent': 'Passerelle-Webhooks/0.1',
          'passerelle-signature': signPayload(body, endpoint.secret),
          'passerelle-event-id': event.id,
        },
        body,
        signal: AbortSignal.timeout(Math.min(this.options.timeoutMs ?? 10_000, left)),
      });
      status = res.status;
      if (redirect) error = `${status}, redirects to ${redirect}: configure the final address`;
      await res.body?.cancel();
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    }
    this.record({ event_id: event.id, event_type: event.type, url: endpoint.url, attempt, status, error, at: new Date().toISOString() });
    const ok = status !== null && status >= 200 && status < 300;
    if (ok) {
      this.options.logger?.info(`webhook ${event.type} -> ${endpoint.url} [${status}]`);
      return this.end(d, null);
    }
    const delay = this.retryDelays[attempt - 1];
    const failed = `webhook ${event.type} of ${event.data.id} -> ${endpoint.url} failed (${error ?? status})`;
    if (delay === undefined) {
      this.options.logger?.error(`${failed}, given up after ${attempt} attempts`);
      return this.end(d, Number.POSITIVE_INFINITY);
    }
    this.options.logger?.warn(`${failed}, retry #${attempt} in ${Math.round(delay / 1000)}s`);
    if (!this.store) {
      // The application calls `publish` itself, without an engine that queues the event: it waits in memory.
      setTimeout(() => void (this.closed || this.send({ ...d, attempt: attempt + 1 }, event)), delay).unref();
      return;
    }
    await this.end(d, delay);
    if (delay < LOOK_MS) setTimeout(() => void this.take(d.target), delay + 1).unref();
  }

  /** Written again for a while if it fails: an accepted event must not be sent twice because the store was busy. */
  private async end(d: Delivery, retryInMs: number | null) {
    for (let left = 4; this.store; left--)
      try {
        return await this.store.endDelivery(d, retryInMs);
      } catch (err) {
        if (!left || this.closed) return this.options.logger?.warn(`webhook ${d.type} of ${d.transactionId}: its result could not be stored, it may be sent again: ${err}`);
        await new Promise((resolve) => setTimeout(resolve, LOOK_MS));
      }
  }

  private record(d: DeliveryAttempt) {
    this.deliveries.unshift(d);
    if (this.deliveries.length > 200) this.deliveries.length = 200;
  }

  /** What still waits stays in the store. Resolves once the tries in progress are over, so close the store after. */
  async close() {
    this.closed = true;
    clearInterval(this.look);
    await Promise.all(this.inFlight);
  }
}

/** A URL can hold a token: the store only gets this. */
const hash = (url: string) => createHash('sha256').update(url).digest('hex');

/**
 * 307 and 308 keep the POST and its body, so they are followed. `fetch` would follow a 301, 302 or 303 with
 * an empty GET, and its 200 would pass for a delivery: `redirect` says where it leads, without what its path can hide.
 */
async function post(url: string, init: RequestInit): Promise<{ res: Response; redirect?: string }> {
  for (let hops = 0; ; hops++) {
    const res = await fetch(url, { ...init, redirect: 'manual' });
    const location = res.headers.get('location');
    if (res.status < 300 || res.status > 399 || !location) return { res };
    const next = new URL(location, url);
    // `fetch` would answer 200 to a `data:` address.
    if (![307, 308].includes(res.status) || !/^https?:$/.test(next.protocol) || hops === 5) return { res, redirect: next.origin };
    await res.body?.cancel();
    url = next.href;
  }
}
