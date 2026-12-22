# 0019. Save a transaction before calling the operator

**Context.** The engine called the operator first and stored the transaction once it had an answer, up to about 80 seconds later with the retries. A server that stopped in between lost everything: the customer could be debited with no transaction to show for it, `resume()` found nothing, and the `Idempotency-Key` answered `409` for good. A refund also kept its amount reserved on the payment.

**What we want.** Once an operator may have received a request, its transaction is found and followed after a restart, and a retry with the same key never sends a second one. The API does not change: `502 operator_error` still means that nothing was created.

**Options.** Each one was cut after every step:

| Option | Why not |
| --- | --- |
| Store the id in the key only | The key points to nothing after a crash, and a request without a key leaves no trace |
| Store a visible `pending` transaction, delete it if refused | A payment is listed, then disappears |
| Store a visible transaction, end it as `failed` if refused | `502` no longer means that nothing was created |
| A separate table of requests being sent | Works, but adds a table to every store |
| **A hidden row in the same table** | Chosen |

**Decision.**

- Before the operator is called, one write (`saveSending`) stores the transaction as `sending`, links its key to it and, for a refund, reserves the amount on the payment. `sending` is a state of the store, not a status of the API: no read, list or event shows it.
- When the operator answers, the row becomes a normal transaction and its first transition is written. When the operator refuses it, the row and the key are deleted, and the amount of a refund is given back, in one write (`discardSending`).
- While it waits, the sender gives a sign of life every 5 seconds. Another server, or the same one once restarted, that sees the same sign twice, 30 seconds apart, makes the transaction visible with a `recovery` transition. It never sends the request again: it asks the operator, like for any lost answer ([0014](0014-state-machine-v2.md)). It only checks that the sign changed, so a clock that is wrong cannot take over a live request.
- A server looks when it starts, when it receives a retry with the same key, and about every minute. So the death of one server among several is noticed without a restart, usually within 2 minutes. When the store is slow to answer, the server looks less often, but at least every 10 minutes.
- A sender that wakes up after that does not try again, and its answer, if it has one, is added to the visible transaction. A sender that cannot reach the store when the operator answers keeps the answer and tries again every 5 seconds.
- If the database lost the transaction during the call, for example in a failover to a replica that was late, the sender stores it again. A retry that arrived in between was sent too, since its key was gone: both are shown.
- An error that says nothing about the operator, such as an accepted request whose answer was cut halfway, is a lost answer, not a refusal. Getting a token, or an answer that only carries a payment link, is different: no money can have moved, so an unreadable one is a refusal.
- When the database returns an error during a check, the check runs again 30 seconds later, so a short outage no longer ends the follow-up of a transaction.
- SQLite now writes with `synchronous = FULL`. In WAL mode, `NORMAL` can lose the last commits in a power cut ([SQLite documentation](https://sqlite.org/pragma.html#pragma_synchronous)).

**Consequences.** No new table, column or migration. `Store` loses `reserveIdempotency`, `completeIdempotency`, `releaseIdempotency` and `adjustRefunded`, and gains `saveSending`, `touchSending`, `discardSending` and `listSending`. A store written outside this repository must be adapted. The tests stop the process before and after each of its writes and of its calls to the operator, for every kind of transaction, on every store.

**Limits.**

- After a crash, a retry with the same key gets `409` until the transaction is taken over, 30 seconds after the restart.
- With an operator that cannot be asked by our id, a transaction taken over ends as `unconfirmed`, even if the request never left. This includes a first write that reported an error but went through, if the store stays down for more than 5 seconds after it.
- M-Pesa can answer `5xx` to a request it refused, so a `5xx` counts as a refusal ([M-Pesa](../connectors/mpesa.md)). If the prompt did reach the customer, a retry with the same key sends a second prompt.
- A process that freezes for minutes between its last check and the call to the operator can still send a request that another server has already given up on. No lock can prevent this without help from the operator.
- Looking for interrupted requests reads the whole table, up to 1 second for 500,000 rows in SQLite. The engine rests 100 times longer than it read, up to 10 minutes. An index would remove the cost, with a change to the database.
- A PostgreSQL host that disappears without closing its connections gives no error: a check that was waiting for it may never end, and its transaction is followed again only at the next start.
- A refund that the database lost during the call, and whose amount another refund took meanwhile, cannot be stored again. The log gives the operator's reference every 5 seconds.
- The 2 minutes a lost request is looked for before it fails ([0014](0014-state-machine-v2.md)) compare the clock of the server that sent it with the clock of the server that asks. Keep the clocks of your servers synchronized (NTP).
- A transaction that is already visible when its server dies is followed again when a server starts, when it is refreshed, or when a retry with the same key arrives. The other servers do not look for it by themselves, as before.
- While a server on version 0.5.3 shares the database, during an upgrade, it shows the transactions being sent as `pending`, and one of them disappears if the operator refuses it. Nothing is sent twice. After going back to 0.5.3 for good, a transaction that was being sent at that moment stays `pending` for good: settle it with the operator.
- A key left stuck by version 0.5.3 or older stays stuck: nothing says whether its request was sent. Ask the operator, then delete the key by hand.

**Status.** Accepted. Implemented.
