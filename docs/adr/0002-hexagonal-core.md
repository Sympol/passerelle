# 0002. Hexagonal core

**Context.** Operators, storage and delivery channels will multiply (SQL stores, queues, refunds, more countries). Payment rules (idempotency, one final event, expiry) must not be rewritten for each of them.

**Decision.** `packages/core` contains the domain, the ports (`Connector`, `Store`, `EventPublisher`, `HttpRoute`, `Logger`) and the engine. It performs no I/O of its own. Everything else is an adapter. Test-only behaviour (duplicate webhooks, simulator controls) lives in adapters, never in the engine.

**Consequences.** The engine is tested with the simulator, offline and fast. A new store must implement two atomic operations (`saveIfStatus`, and `saveSending` since [0019](0019-save-before-sending.md)); that is the price of running several processes safely.
