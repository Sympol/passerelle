import type { EventPublisher, PasserelleEvent } from '@nativia/passerelle-core';
import { scenarioFor } from './scenarios.js';

/**
 * Reproduces the `duplicate_webhook` scenario (phone numbers ending in 0005): real operators
 * sometimes notify twice, so the same event is published a second time, with the same id.
 * It wraps the real publishers instead of living in the engine, which stays free of test code.
 */
export class DuplicateWebhookPublisher implements EventPublisher {
  private readonly timers = new Set<NodeJS.Timeout>();

  constructor(
    private readonly inner: EventPublisher,
    private readonly delayMs = 300,
  ) {}

  publish(event: PasserelleEvent) {
    this.inner.publish(event);
    if (event.data.livemode || scenarioFor(event.data.phone).name !== 'duplicate_webhook') return;
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      this.inner.publish(event);
    }, this.delayMs);
    timer.unref();
    this.timers.add(timer);
  }

  close() {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    this.inner.close?.();
  }
}
