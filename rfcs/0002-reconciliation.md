# RFC 0002: Reconciliation of transactions with operator statements

**Status:** in discussion · **Revised:** 2026-12-21, after the review in [#92](https://github.com/nativia-co/passerelle/pull/92): the trust boundary of statements, the spend-reservation rule of RFC 0001 rev 3, the refund route opened by an imported statement, and two further open questions · **Discussed in:** [#88](https://github.com/nativia-co/passerelle/pull/88) · **Reference implementation:** [#88](https://github.com/nativia-co/passerelle/pull/88) · **Comments until:** 2027-01-04

## Summary

Passerelle follows a transaction with polling and webhooks only during its tracking window. If
the operator's confirmation is lost, the customer may have been debited and the operator's
statement may say `succeeded` while Passerelle still shows `pending` or `unconfirmed`. Statements
are also the only way to notice a payment Passerelle never received, an amount or a status that
differs from its own record, or a refund that exists on one side only.

This RFC proposes an optional reconciliation feature:

1. **Import and match.** Import an official statement from an operator, normalize its rows, and
   compare them with the account's transactions and the operator notifications already received.
2. **Repair only what is proved; queue the rest.** Apply a final status from the statement to an
   open transaction only when the statement carries an explicit identifier proof for that exact
   transaction. Every other difference becomes a case for a person.
3. **Make each run accountable.** Record the decision and its proof in an append-only audit,
   seal each run's report with a SHA-256 digest that anyone can recompute, and let a scheduler
   run the process periodically with leases and retries.

A statement is only as trustworthy as the key that imported it. The API authenticates the
bearer key, not the operator behind the file: the proof tiers establish that a row points to a
transaction, not who wrote the row. A key allowed to import statements is therefore a
money-moving key, like one allowed to send payouts (Security). This RFC also adopts the rule of
RFC 0001 rev 3: a statement, a notification or a resolution can make an amount count again,
never free one.

All new records belong to an account (`account_id`). The proposal is additive: it changes no
existing route, payload or webhook. It is **off by default** and is not part of the generated
SDKs while it is evaluated.

Out of scope: creating a payment, payout or refund from a statement; changing a transaction
between two final statuses automatically; requiring connectors to implement reconciliation; and
enabling the feature for servers that do not ask for it.

## Motivation

Polling stops at the end of the tracking window, and a webhook can be lost. When that happens the
money has moved at the operator, the customer has been debited, and Passerelle still holds the
transaction as open. Retrying the operator is not a general answer: the tracking window is over.
An official statement, which the operator already produces, is the missing source of truth.

Today a merchant who wants to use it copies files into a spreadsheet and compares them by hand.
That is slow, unrepeatable, and leaves no audit trail. Automating it naively is worse: a wrong
match would change a payment, deliver an order or cancel a refund based on a coincidence of
amount and phone number.

The feature therefore needs three properties:

- **safe automatic repair** — only on an explicit identifier from the operator's own statement,
  never on a contextual or fuzzy guess;
- **a human queue for everything else** — evidence, severity, acknowledgement, resolution with a
  reason, and a record of who decided what;
- **reproducible execution** — idempotent imports, crash-safe runs, concurrent processes that do
  not work twice, and reports whose integrity can be checked later.

The maintainers asked for this RFC before code review (see the discussion in #88 and the RFC
process being introduced by #87). The reference implementation lives in PR #88. The two ADRs
that describe it (0017 for the decisions, 0018 for the package boundary) are kept with that PR
and wait for the outcome of this RFC.

## Design

### 1. Records

The core gains a reconciliation domain: records with their own identifiers and `account_id`,
and a `ReconciliationStore` port implemented by the memory, SQLite and PostgreSQL stores.

| Record | What it holds |
| --- | --- |
| statement | An imported operator statement: operator, period, format, SHA-256 of the normalized content, line count. |
| entry | One normalized row: amount in ISO 4217 minor units, currency, date, status, references, original row. |
| notification | A normalized operator notification, deduplicated on `event_id` or a fingerprint of its fields. |
| run | One execution: period, statements, status, attempts, lease, statistics, report. |
| match | A transaction-to-entry match with its tier, score, evidence and `proof` flag. |
| case | One discrepancy: type, severity, state, the transaction and/or entry, observed values, resolution. |
| report | A sealed snapshot of a run: matches, cases, statements, audit, summary and digest. |
| audit | Append-only log of every decision, including automatic resolutions. |

A case is unique for an account by its deterministic dedupe key (type + transaction/entry/
notification). `occurrences` and `last_seen_at` grow across runs. A dismissed case stays
dismissed; a resolved case is reopened if the same difference is seen again. States are `open`,
`in_review`, `resolved` and `dismissed`; critical or high `open`/`in_review` cases are the
alerts returned by `GET /v1/reconciliation/alerts`.

### 2. Statement formats and normalization

A format is chosen explicitly on import; the original row is always kept. The reference
implementation ships these adapters:

| Format | Source | Notes |
| --- | --- | --- |
| `mtn_momo_csv` | MTN MoMo CSV | `;` or `,`, `Financial Transaction ID`, `External ID`, amounts like `15,000`, statuses like `SUCCESSFUL` |
| `orange_money_csv` | Orange Money CSV | French headers, `DD/MM/YYYY HH:mm` dates, amounts like `7 500,00`, statuses like `RÉUSSI` |
| `wave_json` | Wave JSON | array or `{ transactions: [...] }`, `client_reference`, `counterparty_phone` |
| `mpesa_csv` | M-Pesa CSV | `Receipt Number`, KES by default (two decimals: `1500.00` → `150000`) |
| `generic_csv` | Generic CSV | flexible headers, detected delimiter, quoted fields |
| `generic_json` | Generic JSON | array or `entries`/`transactions`/`records`/`data`, `amount_minor` accepted |
| `normalized_json` | Normalized entries | sent as `entries`; no parsing |

Statement amounts are in major units, as on the operator file, and are converted to the
currency's minor unit without floating point. A precision the currency cannot represent is
refused. Dates without an offset are read in the supplied `timezone` (UTC by default).

An invalid row fails the whole import with a 400 naming the line and the field; no partial
import is kept. Importing the same content (same operator, period and normalized rows) returns
the existing statement: it is deduplicated by the SHA-256 of the normalized content. A
statement may contain zero rows, which is useful to detect internal transactions absent from
the statement.

A normalized notification can be recorded through the API. It is deduplicated per account. It
is corroborating evidence: a notification that contradicts the statement creates a
`notification_conflict` case and blocks automatic resolution; a notification with no
counterpart creates `unmatched_notification`.

### 3. Matching and proof

The matcher is a pure function, testable without a database. References are normalized (NFKC,
uppercase, spaces and punctuation removed), so `op-9001`, `OP 9001` and `OP_9001` match.

| Tier | Example | Identifying proof? |
| --- | --- | --- |
| `exact` | same `operator_reference` | yes |
| `normalized` | references equal after normalization | yes |
| `reference` | same merchant reference, Passerelle id, or refund reference to its payment | only for a direct equality: same merchant reference on both sides, or the exact Passerelle id in the statement |
| `contextual` | amount + currency + last 8 phone digits + date within tolerance, without reference | **no** |
| `fuzzy` | a typo in a long reference (similarity ≥ 92 %) | **no** |

`proof: true` means the official statement line carries an explicit identifier that designates
the transaction: an identical or normalized `operator_reference`; an equal normalized merchant
reference with no contradicting `operator_reference`; or an exact Passerelle transaction id.
Cross references (statement `reference` against internal `operator_reference`, or the reverse)
and a refund's `payment_reference` link are clues, not proof: they never trigger an automatic
change.

The 0–1 score adds corroboration (equal amount and currency, date in tolerance, phone). Two
candidates less than 0.02 apart produce `ambiguous_match`; the engine does not choose. Equal
`operator_reference` values duplicated in a statement produce `duplicate_statement_entry`; only
the first row is matched, and contradictory duplicate values make the case `high` and forbid
automatic resolution. The date tolerance is 24 hours by default; a larger gap creates a
`date_mismatch` (`low`) without blocking a status correction that has an identifying proof.

### 4. What changes automatically, and what waits

An **open** transaction (`pending` or `unconfirmed`) may move to the **final** status observed in
the statement (`succeeded`, `failed` or `expired`) only when all of these hold:

- the statement row carries an identifying proof (`proof: true`) for this transaction;
- the amount and currency are identical, the match is unambiguous, and there is no conflict;
- the statement row has a final status;
- there is no conflicting duplicate and no contradicting notification.
- for a refund, the final status is `succeeded`.

A `contextual` or `fuzzy` match, a cross reference, a refund link, or anything inferred from
amount, phone and date **never** changes a payment, even with a high score. The case stays open
with `automatic_resolution_blocked_reason: "no_reliable_operator_proof"`, raises an alert and
waits for a person. The proof (tier, score, evidence, statement line) is kept in the match and
in the `case.auto_resolved` audit event. The transition has `source: "reconciliation"` and
publishes the same final event as any other status change.

A final status contradicted by the statement (internal `succeeded` against operator `failed`,
for example) is never changed automatically. It needs a manual resolution with
`apply: "operator_status"`, which appends a `manual` transition, publishes the correcting final
event, and records the actor and their note. This is the only way a final status can change.
Automatic corrections also cover a refund that is open internally while the statement says
`succeeded`; the same proof and ambiguity rules apply. A statement that marks an open refund
`failed` or `expired` is different: applying it would release the amount held in
`amount_refunded`, letting a new refund be attempted while the operator may still settle the
first one. It therefore becomes a case for a person, never an automatic correction. This is a
change to the reference implementation, which currently allows that automatic move too.

The same restriction applies to a manual resolution: `apply: "operator_status"` must not move
an open refund to `failed` or `expired`, because that would also release the amount held in
`amount_refunded`. A person can close the case with `apply: "none"`, leaving the status, or wait
for the operator's own status through the normal refresh or polling path. Only an operator's
own final status, handled by the normal lifecycle, releases `amount_refunded`. Reconciliation —
automatic or manual — never does. The reference implementation currently applies the manual
correction and lowers `amount_refunded`; this must change before acceptance.

The automatic step can be turned off inside an enabled deployment:
`PASSERELLE_RECONCILIATION_AUTO_RESOLVE=false` (proposed; the engine already has an
`autoResolve` option) leaves import, matching, cases and reports working while every status
change waits for a person. The deployment setting is a ceiling, not a default: a run request
may send `auto_resolve: false` to be stricter for that run, but `auto_resolve: true` never turns
automation on when the server set it to false. The effective policy requires both the server
setting and the request's choice to allow it. The reference implementation currently spreads
the run request into the engine and lets `auto_resolve: true` override the setting; this is a
defect to fix before acceptance.

We weighed refusing a refund on a payment whose `succeeded` comes from automatic reconciliation.
We do not propose that guard: the feature exists to recover these payments, and the controls
are the money-moving `reconciliation` scope, RFC 0001's spending limits and the optional
`PASSERELLE_RECONCILIATION_AUTO_RESOLVE=false`. We do not rely on an operator refusing to refund
a payment it never completed. Whether to add a stricter guard is still open (question 6).

Discrepancy types and default severities:

| Type | Meaning | Default severity |
| --- | --- | --- |
| `missing_in_passerelle` | statement has a transaction Passerelle does not know | critical if success, medium if pending, low if failed |
| `missing_in_statement` | internal transaction of the period absent from the statement | high if success, medium if open |
| `amount_mismatch` | amounts differ | high |
| `currency_mismatch` | currencies differ | critical |
| `date_mismatch` | date gap beyond tolerance | low |
| `status_mismatch` | contradictory statuses | critical when a success contradicts a failure/expiry, else high |
| `refund_not_processed` | refund open in Passerelle, `succeeded` in the statement | high; auto-resolved when safe |
| `refund_not_recorded` | refund in the statement with no Passerelle refund | critical if success |
| `refund_missing_from_statement` | successful internal refund absent from the statement | high |
| `notification_conflict` | notification contradicts statement or transaction | high |
| `unmatched_notification` | notification without statement or transaction | high |
| `duplicate_statement_entry` | same operator reference more than once | medium, high if values contradict |
| `ambiguous_match` | several equally plausible candidates | high |

A case is acknowledged, resolved or dismissed through the API. Dismissal requires a reason.
Every action increments `revision`; concurrent actions fail with 409, not with a silent
overwrite. A run is idempotent: a run is reserved by its dedupe key, a case is updated through
its key, an import is deduplicated by its fingerprint.

### 5. API surface

Every route is under `/v1/reconciliation`, uses the same bearer key as the rest of the API, and
is limited to the key's account.

| Method | Path under `/v1/reconciliation` | Purpose |
| --- | --- | --- |
| `GET` | `/formats` | list the statement formats |
| `POST`, `GET` | `/statements` | import (idempotent), list |
| `GET` | `/statements/{id}` | read a statement and its entries |
| `POST`, `GET` | `/notifications` | record a normalized notification, list |
| `POST`, `GET` | `/runs` | start a reconciliation, list runs |
| `GET` | `/runs/{id}` | read a run |
| `GET` | `/runs/{id}/cases`, `/runs/{id}/matches`, `/runs/{id}/audit` | details of a run |
| `GET` | `/reports`, `/reports/{id}`, `/reports/{id}/verify` | list, read, verify a report |
| `GET` | `/cases`, `/cases/{id}`, `/cases/{id}/audit` | read cases and their audit |
| `POST` | `/cases/{id}/acknowledge`, `/cases/{id}/resolve`, `/cases/{id}/dismiss` | move a case forward |
| `GET` | `/alerts` | critical/high open or in-review cases |

`POST /v1/reconciliation/runs` takes an operator, a period and optionally `statement_ids`; it
selects overlapping statements, returns `{ run, report, claimed }`, and fails with 400 before
creating anything if no statement covers the period.

**Why its own contract.** The other clients are generated from `spec/openapi.yaml` (ADR 0011).
Adding these routes there now would generate methods in every SDK for an API that has not been
accepted. The new contract is `spec/reconciliation.openapi.yaml`; it is reviewed on its own.
If the RFC is accepted, the routes can later be folded into the main contract and generated
clients, or the separate file can remain if that proves simpler. Until then this feature adds
no method to any SDK, including the Java client.

### 6. Optional, and off by default

This is the part of the design the prototype does not yet match. In PR #88, the CLI builds the
engine in both `passerelle dev` and `passerelle start`, the scheduler runs unless
`PASSERELLE_RECONCILIATION_DISABLED=true`, the API routes answer 404 only when no engine is
handed to the server, and the shipped stores create the reconciliation tables unconditionally.

The RFC proposes to make the feature opt-in:

- a server that has not enabled reconciliation behaves as it does today: no `/v1/reconciliation`
  route, no `/reconciliation` console, no scheduler, no reconciliation table created by its
  stores, and no reconciliation package loaded;
- one switch, `PASSERELLE_RECONCILIATION=true`, turns on the API, the console, the scheduler and
  the schema migration (the exact name is open to discussion). The existing
  `PASSERELLE_RECONCILIATION_INTERVAL_MS`, `PASSERELLE_RECONCILIATION_LOOKBACK_DAYS` and
  `PASSERELLE_RECONCILIATION_MAX_ATTEMPTS` settings then tune it;
- `PASSERELLE_RECONCILIATION_DISABLED` from the prototype is replaced by this switch, not kept
  next to it;
- stores that do not use reconciliation, including third-party stores, are not required to
  implement the new port until they enable it.

How the stores skip the schema when the switch is off is an implementation choice: conditional
migrations, a separate migration step, or an extension loaded at startup. It does not change
the answer to the reviewer's question: an unused server must not pay for the feature.

### 7. Atomicity, audit and reports

- **A resolution is one atomic step.** `ReconciliationStore.commitCase` compares the case
  revision and the transaction status, then writes the case, the transaction, its transition,
  the optional refund-cache adjustment and the audit event in one SQLite/PostgreSQL transaction
  (or one step in the memory adapter). A crash cannot leave a resolved case without its fix; a
  lost race changes nothing and the case stays open.
- **The audit is append-only.** SQLite and PostgreSQL triggers refuse `UPDATE` and `DELETE` on
  the reconciliation audit table, as the transaction transition log already does (ADR 0014).
  Actions carry an actor (`api`, `dashboard`, a scheduler or a reviewer) and their details.
- **A report is a sealed snapshot.** A run stores its report with the statements and their
  SHA-256, matches, the cases as they stood at the end of the run, the audit trail and a summary.
  `integrity.digest` is the SHA-256 of the canonical (recursively sorted-key) JSON without that
  digest, under `canonicalization: "sorted-json-v1"`. `verifyReconciliationReport` recomputes it
  without a database. Later manual actions do not change the snapshot.

The digest is an integrity check, not an authentication mechanism: someone who can rewrite the
report can recompute its digest. To make a report hold against an untrusted database
administrator, a merchant must copy the digest (or the whole report) somewhere they trust, or a
later version must sign reports. This RFC proposes to state the limit and not to claim more.

### 8. Periodic runs and recovery

`ReconciliationScheduler` runs in `passerelle dev` and `passerelle start` when the feature is
enabled. For each `{ account, operator }` target it selects statements whose period overlaps
the last `lookback_days` (31 by default), hashes the set of statement ids into a dedupe key
`scheduled:<operator>:<hash>`, and calls `reconcile()` with `max_attempts`, a lease
(`lease_ms`) and `trigger: "scheduled"`. The same statement set produces one run across
processes; a new statement changes the key and starts a new run. Failed runs are retried after a
delay, runs whose lease expired are taken over, and the number of attempts is bounded. All
decisions are persisted and deduplicated, so a resumed run replaces its matches, updates the
same cases, and changes a transaction at most once through compare-and-set.

Assumed limits: 20 000 lines per statement, 4 MiB request bodies, 24-hour default date
tolerance, 31-day default look-back. The matcher currently loads all transactions of one
account and operator; `listTransactionsForReconciliation` is the single query to optimize when
volumes grow. Real operator formats vary by country and change over time: each new export is an
adapter with a fixture test, owned with the connector it belongs to.

## Compatibility

- No existing route, request or response changes. A resolution that changes a transaction
  publishes the same final event as any other status change, with `source: "reconciliation"`, a
  value the transition contract already allows.
- The API is in a separate contract (`spec/reconciliation.openapi.yaml`); generated clients and
  the Java SDK do not change while the proposal is evaluated.
- New tables and a new `ReconciliationStore` port are additive. With the opt-in switch above,
  a server that does not enable reconciliation creates no table and does not implement the port.
  Third-party stores must implement it to use the feature.
- Node.js 22 or newer stays the supported runtime, as for the rest of the repository.
- Existing webhook consumers that treat a second final event as unexpected must be told about
  manual final-to-final corrections: they receive a correcting event with a `manual` transition
  and must treat it as an explicit correction. Automatic resolution never changes a final
  status.

## Security

- **Who wrote the statement.** A bearer key authenticates a request, not the operator behind a
  file. Statements and notifications come from an API caller; nothing checks them with the
  operator's API or ties a row cryptographically to the operator. The proof tiers show that a
  row points to a transaction, not who wrote the row. The routes remain limited to the key's
  account, as everywhere else. The audit's `actor`, `imported_by` and
  notes are caller-supplied labels too, not authenticated identities. A key that may import
  statements or notifications can therefore assert a final status, and with `refunds` make a
  payment refundable. This RFC treats reconciliation as a money-moving scope like `payouts`;
  until RFC 0001 scopes exist the key is the full account key and can already send payouts and
  refunds, so the feature adds no power beyond it.
  Open question 9 asks whether these labels should be bound to the key or to a named reviewer,
  and whether an operator signature or a fetch-back from the operator's API is worth adding
  later; neither is promised for the first version.
- **Refunds are money out.** A payment made `succeeded` by automatic reconciliation stays
  refundable: the point of the feature is to recover a payment the operator confirms before
  the customer can be refunded. The `reconciliation` scope, RFC 0001's spending limits and the
  optional `PASSERELLE_RECONCILIATION_AUTO_RESOLVE=false` are the controls. Reconciliation,
  automatic or manual, never moves an open refund to `failed` or `expired` from a statement
  (section 4), because that would free `amount_refunded` for another refund; only the
  operator's own status does.
- **Spending limits (RFC 0001 rev 3).** We adopt its one-way rule: a statement, a notification
  or a resolution can make an amount count again, never free one. `commitCase` updates the
  spend reservation in the same database transaction as the case, transaction, transition and
  audit. A correction to `succeeded` moves a released reservation back to committed and counts
  it again from its original date; a correction to `failed` or `expired` releases nothing; a
  `missing_in_passerelle` entry has no reservation. This integration belongs to the core
  contracts PR and to the engine PR in the rollout; the reference implementation has no
  spending limits yet, so it arrives with RFC 0001.
  Open question 10 tracks the remaining details: the reservation columns and indexes, and the
  audit entry for a manual final-to-final correction. They do not change the one-way rule and
  are settled with RFC 0001's contract PR.
- **Money-changing decisions are narrow and reviewable.** Automatic changes need an explicit
  identifier proof, equal amount and currency, no ambiguity and no conflicting notification or
  duplicate. Everything else is a case with evidence and an actor. Dismissal requires a reason;
  all actions are audited.
- **Input handling.** Imports are limited (20 000 rows, 4 MiB), amounts are converted without
  floating point, invalid rows fail the entire import, and raw rows are kept for audit. Statement
  files contain personal data (phone numbers); the guide should say who may read them, and the
  API must not log statement contents or raw rows.
- **Integrity.** The audit is append-only through database triggers; reports carry a canonical
  SHA-256 digest. Both are evidence, not a defence against an administrator who can write the
  database and recompute the digest. A merchant who needs that guarantee must keep the digest
  outside Passerelle, or a later proposal must sign reports.
- **Concurrency and replay.** Idempotent imports and runs, a store-claimed lease, compare-and-set
  on transaction status and case revision, and bounded retries prevent a retry or two workers
  from applying the same correction twice.

## Alternatives

- **Do nothing / manual spreadsheets.** Cheapest to build, but does not scale, leaves no audit
  trail, and invites unsafe manual matching. Rejected as the only answer; the feature keeps a
  manual path, with evidence.
- **Match on amount, phone and date, and auto-correct on a high score.** A coincidence (same
  amount, same day, same operator) can change the wrong payment. Rejected: those matches are
  clues; only an explicit identifier from the official statement is proof.
- **Auto-correct final-to-final contradictions.** A statement may be partial, late or wrong.
  Rejected: final contradictions are for a person, with an explicit `operator_status` action.
- **Put the logic in each connector.** Every connector would duplicate matching, cases, audit
  and reports, and statements mix operators. Rejected: the domain lives in core, the policy in
  `@nativia/passerelle-reconciliation`, the connectors stay adapters.
- **Create missing transactions from a statement.** Rejected for now: a statement line is
  evidence of money moved, not a payment instruction. It becomes a case.
- **Put the routes in `spec/openapi.yaml` immediately.** It would generate unreviewed methods in
  every SDK. Kept separate until the RFC is decided.
- **Always on.** Simpler for a demo; a server that never reconciles would still get tables,
  scheduler and routes. The RFC chooses opt-in and leaves the switch details open.
- **Sign or publish report digests.** Rejected for the first version: it needs a key-management
  story Passerelle does not have yet. The RFC states the digest limit instead and leaves the
  question open (question 4).

## Open questions

1. **Opt-in switch.** Is `PASSERELLE_RECONCILIATION=true` the right name, and should the
   scheduler run by default in `passerelle dev` only? How should conditional schema migrations
   work for SQLite and PostgreSQL without complicating third-party stores?
2. **Scopes.** RFC 0001 rev 3 leaves the scope of these routes to this RFC. We propose one
   `reconciliation` scope for `/v1/reconciliation`, treated as money-moving like `payouts`: a
   key with it can import a statement, set a status and, with `refunds`, make an unpaid payment
   refundable. Should reads and writes be separate scopes for a dashboard, or should the first
   version only offer `full` and `reconciliation`? Can a key read cases without seeing statement
   contents?
3. **Retention and personal data.** How long are raw statements, notifications, reports and
   audit events kept? Do we need a redaction or purge command? What is the retention for an
   operator statement that contains phone numbers?
4. **Report trust.** Is a SHA-256 digest stored with the report enough, or should the digest be
   signed, or published in a merchant's audit log? What does "verifiable" promise to an auditor?
5. **Formats.** Which operators and countries are in the first scope, who maintains a format
   when the operator changes its export, and how do we handle statements without an identifier
   a merchant can rely on?
6. **Automatic and manual corrections.** We propose exposing the engine's `autoResolve` option
   as `PASSERELLE_RECONCILIATION_AUTO_RESOLVE=false` (true by default inside an enabled
   deployment), with the server value as a ceiling over any per-run `auto_resolve` option.
   Should a payment succeeded by automatic reconciliation be refundable without further
   review? We propose yes, with the money-moving scope and the spending limits as the control
   (Security). Should `apply: "operator_status"` on a final transaction be enabled by default,
   or require an explicit configuration or a second approver?
7. **Volume and pagination.** What are the limits for a large merchant — statement size, run
   duration, pagination of cases and reports, and archive of old reports? The current matcher
   loads all transactions of one account/operator.
8. **SDK surface.** After acceptance, should these routes be generated in the SDKs, or remain a
   server-only API because a merchant backend reconciles its own data?
9. **Authenticated audit labels.** `actor`, `imported_by` and notes are caller-supplied today.
   Should Passerelle bind them to the key, to a named reviewer, or later to an operator-signed
   statement or a fetch-back from the operator's API? Does a first release need more than the
   caller-supplied label and the key that made the call?
10. **Spending-limit integration details (with RFC 0001 rev 3).** The one-way rule is adopted,
    but the reservation columns and indexes, and the audit entry for a manual final-to-final
    correction, remain to be settled with RFC 0001's contract PR. Should a manual
    `operator_status` correction that turns a final `succeeded` into `failed` write its own
    audit event on the reservation, or is the case audit enough?

## Rollout

If accepted, the code comes in reviewable pull requests that link this RFC; PR #88 stays open as
the reference implementation meanwhile. ADR 0017 and ADR 0018 move to Accepted when the RFC is.

1. **Core contracts and stores** — reconciliation records, `ReconciliationStore`, memory/SQLite/
   PostgreSQL implementations and contract tests; the schema is created only when the feature is
   enabled; once RFC 0001 is accepted, the reservation row and its update contract.
2. **Statement formats and matching** — workspace scaffold, canonical hashing, normalization,
   the format adapters and the pure matcher with fixture tests, including the refund rule of
   section 4.
3. **Engine, cases, sealed reports and scheduler** — reconciliation engine, case lifecycle,
   atomic `commitCase` (with the spend reservation when RFC 0001 is accepted), report sealing,
   retries and leases.
   Tests also pin the policy: a payment whose success came from automatic reconciliation stays
   refundable; an open refund is never moved to `failed` or `expired` by reconciliation,
   automatic or manual; and `PASSERELLE_RECONCILIATION_AUTO_RESOLVE=false` leaves every
   reconciliation finding open to a person, even when the run request sends `auto_resolve: true`.
4. **Server API** — `/v1/reconciliation` routes and `spec/reconciliation.openapi.yaml`.
5. **Console and operations** — `/reconciliation` page, CLI scheduling, environment reference,
   `docs/reconciliation.md`, README entries and ADRs.

Each step builds and passes its tests before the next. The first release is opt-in and labelled
as a preview. Nothing is added to the generated SDKs until a later explicit decision. The
comments on this RFC stay open for 14 days; the maintainers record Accepted or Declined at the
top of this file either way.
