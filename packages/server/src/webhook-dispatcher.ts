import { type EventPublisher, type Logger, type PasserelleEvent, signPayload } from '@nativia/passerelle-core';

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
  /** Delays between attempts, in ms. Default: 1s, 5s, 30s, 2min, 10min, 1h. */
  retryDelaysMs?: number[];
  timeoutMs?: number;
  logger?: Logger;
}

/**
 * Sends signed events to your endpoints, again when the answer is not a 2xx or does not come, until the last delay
 * (a little over an hour by default), so an event can arrive more than once. The retries live in memory: a restart
 * loses them. ADR 0016 decides a persistent queue with retries over at least 72 hours; it is not built yet.
 */
export class WebhookDispatcher implements EventPublisher {
  readonly deliveries: DeliveryAttempt[] = [];
  private readonly timers = new Set<NodeJS.Timeout>();
  private readonly retryDelays: number[];

  constructor(private readonly options: WebhookOptions) {
    this.retryDelays = options.retryDelaysMs ?? [1_000, 5_000, 30_000, 120_000, 600_000, 3_600_000];
  }

  get endpoints() {
    return this.options.endpoints;
  }

  publish(event: PasserelleEvent): void {
    const body = JSON.stringify(event);
    for (const endpoint of this.options.endpoints) void this.attempt(endpoint, event, body, 1);
  }

  private async attempt(endpoint: WebhookEndpoint, event: PasserelleEvent, body: string, attempt: number) {
    let status: number | null = null;
    let error: string | null = null;
    try {
      const res = await fetch(endpoint.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'user-agent': 'Passerelle-Webhooks/0.1',
          'passerelle-signature': signPayload(body, endpoint.secret),
          'passerelle-event-id': event.id,
        },
        body,
        signal: AbortSignal.timeout(this.options.timeoutMs ?? 10_000),
      });
      status = res.status;
      await res.body?.cancel();
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    }
    this.record({ event_id: event.id, event_type: event.type, url: endpoint.url, attempt, status, error, at: new Date().toISOString() });
    const ok = status !== null && status >= 200 && status < 300;
    if (ok) {
      this.options.logger?.info(`webhook ${event.type} -> ${endpoint.url} [${status}]`);
      return;
    }
    const delay = this.retryDelays[attempt - 1];
    if (delay === undefined) {
      this.options.logger?.warn(`webhook ${event.id} to ${endpoint.url} abandoned after ${attempt} attempts`);
      return;
    }
    this.options.logger?.warn(
      `webhook ${event.type} -> ${endpoint.url} failed (${error ?? status}), retry #${attempt} in ${Math.round(delay / 1000)}s`,
    );
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      void this.attempt(endpoint, event, body, attempt + 1);
    }, delay);
    timer.unref();
    this.timers.add(timer);
  }

  private record(d: DeliveryAttempt) {
    this.deliveries.unshift(d);
    if (this.deliveries.length > 200) this.deliveries.length = 200;
  }

  close() {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
  }
}
