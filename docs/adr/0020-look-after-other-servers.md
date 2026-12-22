# 0020. Look after the transactions of other servers

**Context.** Each server follows the transactions it created. When several servers share a database and one of them dies, nobody follows its `pending` and `unconfirmed` transactions until some server starts, refreshes one, or receives a retry with the same key. The customer has paid, and the merchant gets no webhook. A database that vanishes, or a write that reports an error although it went through, had the same effect.

**What we want.** As long as one server is alive and reaches the database, every open transaction is checked until it is settled, and each change of status sends its event once. Never a failure decided because two servers do not have the same time ([0014](0014-state-machine-v2.md)). No change to the API or to the tables.

**Options.** Three servers, 60 open payments, one of them dies, simulated:

| Option | Last payment settled | Checks per minute and per payment | A server whose clock is 90 seconds ahead |
| --- | --- | --- | --- |
| Before | never | 2 | right |
| Every server follows everything | 14 s | 6 | fails payments that went through |
| Only look at transactions past their delay | 297 s | 2 | right |
| One look a minute, all at once | 4 s | 4 | fails payments that went through |
| **One look a minute, spread, deciding 2 minutes late** | 104 s | 4 | right |

Storing which server follows each transaction would cost fewer checks, but needs a new column and a write for each sign of life.

For a database that vanishes, a time limit on every query was tried first. It also gives up on a query that waits for a lock or for a standby. The database then ends that query later, and each new try leaves one more connection open.

**Decision.**

- Every minute, a server lists the open transactions and checks once each one it does not follow itself. The checks are spread over a minute, so that the operator does not get them all together. Looking for interrupted requests ([0019](0019-save-before-sending.md)) reads more, so it can happen less often.
- Only the server that sent a transaction may decide at the exact time what depends on the time: failing a request the operator does not know, and reporting `unconfirmed`. Any other server decides it 2 minutes later, however it met the transaction: a look, a start, a retry, a refresh or a takeover. A final status given by the operator counts at once.
- When the write of a change of status reports an error, the server looks in the log every 5 seconds for a transition it wrote. It sends the event if there is one, and stops if another server wrote one instead: a status is left only once.
- An event is dated when the status changed, even if it could only be sent later.
- A server does not check a transaction made with live keys if it only has test keys for that operator, nor the other way round.
- With a `postgres://` URL, when a connection has been in use for 30 to 45 seconds, the store asks the database, on a new connection, whether it still works for it. If the database says no, the connection is closed, its query fails, and the check runs again later. Without an answer, or if the database refuses the connection, nothing is closed and the store asks again every 15 seconds. So a query that waits for a lock is left alone.

**Consequences.**

- The payments of a server that died are checked by the others within about 2 minutes, then about every minute.
- Each other server adds one check a minute for each open transaction. One that started, or received a retry or a refresh, while the transaction was open checks it as often as its own.
- A server alone checks nothing more than before. After a restart, it decides 2 minutes later what depends on the time.
- The server that settles a transaction sends its event. So all the servers of one database need the same operator keys and the same webhook settings, and an `onEvent` listener does not see every event of the transactions its own process created.

**Limits.**

- This starts with `resume()`, which `passerelle start` calls. An application that runs the engine itself must call it.
- Clocks more than 2 minutes apart can still cause a false failure. Keep the clocks of your servers synchronized (NTP).
- A server that dies between the write of a status and its webhook still loses that webhook, and so do the retries waiting in its memory. Only the persistent delivery queue ([0016](0016-webhook-delivery.md)) can prevent it.
- Each server reads all the open transactions every minute, including the `unconfirmed` ones that are too old to be checked: about half a second for 50,000 of them. Settle them with the operator.
- To ask its question, the store needs one connection more than its pool: count it if you limit the connections of its role. While the database does not answer, `close()` waits.
- A database that vanishes while it sends a long answer still counts as working for that connection, until the system of its host notices. A server that vanishes while it creates the tables, or stores a new transaction, can block the others for 10 seconds.
- The store does not watch a `pg.Pool` given by the application: set its own limits. Behind a pooler such as PgBouncer (not tested), the database cannot say which connection it works for. A silent connection then lasts until the system gives up, which can take Linux 13 to 30 minutes ([tcp(7)](https://man7.org/linux/man-pages/man7/tcp.7.html)).

**Status.** Accepted. Implemented.
