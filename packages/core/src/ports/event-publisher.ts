import type { PasserelleEvent } from '../domain/transaction.js';

/**
 * Output port: where domain events go once a transaction reaches a final status.
 * Adapters: signed webhooks (server package), a message queue, an audit log, a test spy...
 */
export interface EventPublisher {
  publish(event: PasserelleEvent): void;
  close?(): void;
}
