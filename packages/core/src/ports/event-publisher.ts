import type { PasserelleEvent } from '../domain/transaction.js';
import type { Store } from './store.js';

/**
 * Output port: where domain events go once a transaction reaches a final status.
 * Adapters: signed webhooks (server package), a message queue, an audit log, a test spy...
 */
export interface EventPublisher {
  publish(event: PasserelleEvent): void;
  /** Endpoints whose events must survive a crash: they are queued with the change of status. One that wraps another gives its `targets` and passes `start` on. */
  readonly targets?: readonly string[];
  /** Called by the engine: where its events wait, and the targets that it queues them for. */
  start?(store: Store, targets: readonly string[]): void;
  close?(): void | Promise<void>;
}
