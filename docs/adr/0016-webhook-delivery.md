# 0016. Webhook delivery contract

**Context.** Merchants deliver goods when a webhook says `payment.succeeded`. Networks fail, processes restart, and events can arrive twice, late or out of order ([0014](0014-state-machine-v2.md) adds late transitions). The rules must be written once, so every merchant integration and every SDK helper handles them the same way.

**Decision.**
- **At least once.** An event may be delivered more than once; each event has a stable `id` for deduplication.
- **Signed and timestamped.** The signature covers the timestamp and the body; receivers reject events outside a tolerance window to prevent replay. Secrets can be rotated with two valid secrets at once.
- **Retries** with growing delays over at least 72 hours, then the endpoint is marked failing and the merchant is told. Deliveries are recorded and can be replayed from the dashboard.
- **No ordering guarantee.** Each event carries the transaction's version (its number of transitions); receivers ignore an event older than what they have.
- **Thin and full**: the event carries the transaction as it was at that version; receivers who need the latest state call `GET`.

**Consequences.** The webhook dispatcher gains a persistent delivery queue in persistent stores. SDKs and docs ship a verification helper. The duplicate and late scenarios of the simulator become the conformance tests of this contract.

**How the queue works.** Options were compared by simulation, then on real servers that were killed.

| Option | What it loses or costs |
| --- | --- |
| Retries in memory (until 0.5.4) | A restart, a crash before sending, an outage of more than 73 minutes |
| Send again at each start what changed lately | A server that dies while another one runs; every recent event is repeated at each start |
| Read the log of transitions from a cursor | PostgreSQL can commit a lower number after a higher one: that event is never seen |
| Rows in the table of transactions | Nothing lost in the trials, but they count in every report on that table, and nothing indexes what is due |
| **A table of its own** | Nothing lost in the trials. One small row for each event and endpoint, until it is accepted |

- `deliveries (event_id, target, transaction_id, type, attempt, next_at)` is written in the same step as the change of status. The server that wrote it sends the event at once; if it dies, another one, or the next start, takes the row 30 seconds later.
- The row holds neither the payment nor the URL, which can contain a token: `target` is a hash of the URL.
- An event only goes to the URL it was queued for. When that URL is changed or removed, the event stays, unsent, and a server says how many there are when it starts. Two ways to make them follow were tried and dropped:
  - Giving them to the current URLs after a minute. While a URL was being added, an older server gave its events to another endpoint; when one was removed, the others received again what they had already accepted.
  - A fixed name for the first URL. During a deploy that changed it, an older server sent new events to the old URL; when it was removed, the next one received again what it had already accepted.
- The event id comes from the id of the transition, so every try, by any server, has the same one.
- A retry is built from the transaction as it is now, not as it was at that version, because the row does not hold it. The row is dropped if the status moved on: its next event tells it. So an event sent late can show refunds made since (`amount_refunded`).
- A row is only taken for 30 seconds, so an endpoint has 25 seconds at most to answer (10 by default). The end of a try that lasted longer changes nothing, unless the event was accepted.
- Retries after 1 second, 5 seconds, 30 seconds and 2 minutes, then every 10 minutes for 72 hours. After that the row stays, no longer tried, and an error is logged.
- Each server retries at most 20 events at once for each endpoint, so one that comes back is not flooded, and one that hangs holds nobody else.
- 0.5.4 can run on the same database, before, next to or after. It does not read the queue.

**Limits.**

- A crash can still repeat an event.
- A receiver that is slow to answer can handle `unconfirmed` after `succeeded`, whether it was the first try or not, until the version below exists.
- While 0.5.4 runs next to a newer server, what 0.5.4 cannot deliver is lost as before. If it settled a payment whose `unconfirmed` was waiting, that one is dropped too. Update all the servers while the endpoints answer.
- The servers of one database need the same webhook settings, as [0020](0020-look-after-other-servers.md) says.

**Status.** Accepted. Partly implemented: signed events with a stable `id`, the persistent queue and the 72 hours of retries. Not built yet: marking an endpoint as failing and telling the merchant, replay, and the transaction's version in each event. The dashboard only shows the last 200 attempts, in memory.
