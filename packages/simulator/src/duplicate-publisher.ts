import type { EventPublisher, PasserelleEvent, Store } from '@nativia/passerelle-core';
import { scenarioFor } from './scenarios.js';

/**
 * Reproduces the webhook scenarios. It wraps the real publishers instead of living in the
 * engine, which stays free of test code.
 *
 * - `duplicate_webhook` (…0005): real operators sometimes notify twice, so the same event is
 *   published a second time, with the same id.
 * - `late_webhook` (…0013): the event is published long after the status changed, so your app
 *   sees the new status by polling before the webhook arrives.
 */
export class ScenarioWebhookPublisher implements EventPublisher {
  private readonly timers = new Set<NodeJS.Timeout>();

  constructor(
    private readonly inner: EventPublisher,
    private readonly duplicateDelayMs = 300,
    private readonly lateDelayMs = 15_000,
  ) {}

  get targets() {
    return this.inner.targets ?? [];
  }

  start(store: Store, targets: readonly string[]) {
    this.inner.start?.(store, targets);
  }

  publish(event: PasserelleEvent) {
    const scenario = event.data.livemode ? null : scenarioFor(event.data.phone).name;
    if (scenario === 'late_webhook') {
      this.later(event, this.lateDelayMs);
      return;
    }
    this.inner.publish(event);
    if (scenario === 'duplicate_webhook') this.later(event, this.duplicateDelayMs);
  }

  private later(event: PasserelleEvent, delay: number) {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      this.inner.publish(event);
    }, delay);
    timer.unref?.(); // absent in browsers (the website playground runs the engine)
    this.timers.add(timer);
  }

  close() {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    return this.inner.close?.();
  }
}

/** @deprecated Renamed to {@link ScenarioWebhookPublisher}, which also handles `late_webhook`. */
export const DuplicateWebhookPublisher = ScenarioWebhookPublisher;
