# RFC 0003: Report a different amount or currency from the operator as unconfirmed

**Status:** in discussion · **Discussion:** [RFC 0003](https://github.com/nativia-co/passerelle/discussions/99) · **Comments until:** 2027-01-04 · **Origin:** [comment in #92](https://github.com/nativia-co/passerelle/pull/92#issuecomment-7927379563) · **Related:** [#92](https://github.com/nativia-co/passerelle/pull/92), [#95](https://github.com/nativia-co/passerelle/pull/95)

## Summary

An operator can confirm a payment for a different amount or currency than the one Passerelle
asked for. Flutterwave and Orange Money Senegal check what was paid; a lower amount or another
currency becomes `failed` with `operator_error`, although the customer did pay something. A
higher amount in the same currency becomes `succeeded`, but Passerelle records the amount asked,
not the amount paid.

This RFC proposes that any difference between the requested and the reported amount or
currency is an open answer instead. The connector returns `unconfirmed`, a machine-readable
reason, and the amount and currency the operator reported. The transaction keeps the request's
amount and currency, exposes both reported values, and emits no final event.

Reconciliation can then see the difference without changing a final status. A person records
whether the merchant kept the partial payment or refunded the customer outside Passerelle.
Neither outcome pretends that the requested amount was paid.

This changes the `Connector` contract and part of the meaning of `unconfirmed`. It adds no new
final status.

## Motivation

Passerelle sends the amount itself. Reading it back is a safety net for the cases where the
operator charges something else: a partial payment, a stale amount, a different currency, an
operator fee or a wrong amount on the operator side. It is rare, but when it happens the answer
must not be false.

Today, in [Flutterwave](../docs/connectors/flutterwave.md) and Orange Money Senegal, a successful
answer for a lower amount or another currency is a final `failed` with `operator_error`. The
amounts are in `failure_message`. If the payment was a link, the customer has already paid; the
payment page then tells them "No money was taken". That contradicts ADR 0014: `failed` means no
money moved.

The same rule accepts a higher amount in the same currency as `succeeded`, but the transaction
keeps the amount asked. A later refund can only use that lower amount, and no field says what
the customer actually paid.

Reconciliation finds the contradiction after the fact: a statement shows a success where
Passerelle has `failed`, with an amount or a currency difference. But RFC 0002 deliberately
does not change a final status, and setting `succeeded` would still record the amount asked.
The record has to be right before it becomes final.

#95 merged the connector guide with this rule and says the gap is known. The missing piece is
the shape of the answer, which cannot be fixed in an individual connector.

## Design

### 1. A connector answer that says "not what was asked"

`ConnectorResult` gains an answer for "the operator reported a success, but not for the amount
or currency requested". The exact field names are open; the shape is:

- `status: "unconfirmed"`;
- a machine-readable reason: `amount_mismatch` or `currency_mismatch`;
- the amount and currency the operator reported.

An exact amount and currency still returns `succeeded`. A real failure where no money moved
still returns `failed` with an existing `FailureCode`. The new reason is not a failure code:
putting it in `failure_code` would mix "an answer exists" with "the request failed".

The rule covers the three differences: a lower amount, a higher amount and another currency.
Today's higher-amount success is included: it loses the amount actually paid, and a refund
computed from the requested amount would be wrong after a partial refund. Connectors that do not
read an amount back keep their current behaviour until they do.

Polling and `findByRequestId` return the same answer while the operator keeps reporting it. The
normal poller still stops at the end of its window; the transaction then stays `unconfirmed`.

### 2. What the transaction shows

`amount` and `currency` stay the values Passerelle requested: they are the request's record,
not evidence of settlement. Two new optional fields on the transaction carry the operator's
answer. Their proposed names are `reported_amount` and `reported_currency`; they appear in
`GET /v1/payments/{id}`, in the list response and in the transaction's events as part of the
same object.

A transaction in this state is `unconfirmed`, not final. It has the normal `payment.unconfirmed`
event, not `payment.succeeded` or `payment.failed`. The documentation and the payment pages
must stop saying "No money was taken"; they say that a payment of a different amount was
reported and that the merchant must check before delivering or refunding.

No final status is introduced yet. `amount_refunded` is untouched, and the refund API still
refuses a payment that is not `succeeded`, so this answer cannot release refundable amount.

### 3. Closing the case truthfully

Reconciliation sees an `amount_mismatch` or a `currency_mismatch` case, with the amount and
currency from the statement. The amount differs, so the RFC 0002 rules never resolve it
automatically, even when the identifier proof is certain.

A person can record one of two outcomes on the case, with an actor and a note:

- **`kept_partial`**: the merchant accepted what was paid. The transaction remains
  `unconfirmed` with the reported values; the case says what the merchant accepted.
- **`refunded_outside`**: the customer was paid back outside Passerelle. The transaction remains
  `unconfirmed` with the reported values; the case records that fact.

These outcomes belong to the case, not to the transaction's final status. Neither outcome
writes `succeeded` at the amount asked, so the record no longer says the customer paid in full.
What a partial payment should eventually mean in the payment ledger (for example a final
`partially_paid` status) is a larger decision, left open below.

### 4. Connectors that carry the check

Flutterwave and Orange Money Senegal implement the new answer for their amount check. Paystack
(#93), if accepted with the same rule, follows it. The comparison stays in the connector because
only it knows the operator's units and the fields to read. A connector that returns the new
answer must say so in its documentation and tests. The merged connector guide (#95) changes
from "a lower amount is `failed`" to this answer once this RFC is accepted.

## Compatibility

- **No new status or event type.** `unconfirmed` and `payment.unconfirmed` already exist. The
  change is that `unconfirmed` can now mean "the operator answered, but not as asked", in
  addition to "we do not know yet".
- **Final outcomes change.** A payment that was a final `failed` can now stay open. Consumers
  that treat every `unconfirmed` as "no money moved" must be updated: they may not deliver or
  cancel, and now also must check the reported amount before acting. The SDKs and webhook
  documentation need the new fields and this sentence.
- **The transaction's request is unchanged.** `amount` and `currency` remain the request's values.
  The new optional fields are additive; a transaction without a reported difference has none.
- **Versioning.** Changing an existing connector's result from final `failed` to open
  `unconfirmed` is a behaviour change for clients and needs a release note, even though no shape
  is removed. ADR 0012 decides whether this is a minor or a major change.
- Connectors outside the repository that still return the old `failed` answer remain valid; they
  do not get the new fields.

## Threats

- **Misreading an open payment.** `unconfirmed` means "do not deliver, do not cancel" already.
  It now also means "something may have been paid, but not what was asked". The payment page
  and the guide must say this; the old "No money was taken" copy must disappear with the
  connector change.
- **Untrusted operator values.** The reported amount is data from the operator, like its status.
  Validate that it is a non-negative integer and in a currency the connector supports; keep the
  raw message for support, not as a calculation input. No conversion between currencies is
  attempted.
- **Refund exposure.** Because the transaction is not `succeeded`, the refund path cannot use
  `amount_refunded`. If a later decision allows a partial-payment final status, its refundable
  amount must be what was actually paid, never the amount asked.
- **No new trust boundary.** The operator and connector were already trusted for the amount on a
  success; this answer makes the same information visible instead of hiding it in a failure
  message.

## Alternatives

- **Keep `failed`.** Rejected: it says no money moved when money did, sends the wrong payment
  sheet, and leaves reconciliation with a final status it must not change.
- **Write `succeeded` with the amount asked.** Rejected: it says the customer paid in full. This
  was the manual reconciliation path that RFC 0002 removed.
- **Only put the amounts in `failure_message`.** Rejected: merchants cannot filter, display or
  reconcile a machine-readable difference, and the status is still `failed`.
- **Return `unconfirmed` without the reported values.** Rejected: the merchant would know the
  amount was different but not what was paid, so the case still could not be decided truthfully.
- **Add a `partially_paid` final status now.** Attractive, but it changes the public status
  machine, the SDKs, webhooks and refund rules; this RFC keeps the answer open and can be
  followed by a separate decision if needed.
- **Let the connector decide a final outcome.** Rejected: the connector does not know whether the
  merchant wants to keep the partial payment or refund it.

## Open questions

1. **Final outcome.** Should a partial payment the merchant keeps become a new final status
   (`partially_paid`) later, or can it stay `unconfirmed` with the case outcome? The same
   question applies when the customer was refunded outside Passerelle.
2. **Representation in the API.** Are `reported_amount` and `reported_currency` the right fields,
   or should they sit in a `reported` object with the reason? Does it need to be in the generated
   SDKs immediately?
3. **Higher amounts and other currencies.** This RFC proposes one rule for every difference. A
   higher amount in the same currency is currently `succeeded`, and another currency cannot be
   compared without a rate. Should another currency be a difference at all when the operator's
   API has no conversion?
4. **Reason names.** `amount_mismatch` and `currency_mismatch` intersect the reconciliation case
   names. Should they be a new `FailureCode`, a separate field, or a small enum on the
   transaction?
5. **Which connectors.** Should Flutterwave and Orange Money Senegal be the first, and should
   Paystack (#93) follow before its connector is merged?
6. **Reconciliation resolution.** Are `kept_partial` and `refunded_outside` the right outcome
   values, and should they live only on the case or also on the transaction's metadata? Does the
   audit need the actor and a note as it does for other resolutions?

## Rollout

If accepted:

1. **Contract and core** — the new `ConnectorResult` answer; store and expose the reported
   amount and currency; update the transaction documentation; keep `amount`, `currency` and
   `amount_refunded` unchanged.
2. **Connectors** — Flutterwave and Orange Money Senegal return the new answer for all amount and
   currency differences; tests cover lower, higher and other-currency answers; the merged guide
   (#95) and the connector pages change.
3. **Docs and clients** — remove the "No money was taken" copy; document `unconfirmed` and the
   new fields; regenerate the SDKs; release note for the changed outcome.
4. **Reconciliation** — the case already exists through the amount/currency mismatch. Add the two
   case outcomes (`kept_partial`, `refunded_outside`) with audit and tests; automatic resolution
   remains impossible because the amounts differ.

The first version deliberately adds no final status. A later RFC can decide whether a partial
payment the merchant keeps deserves one, and what its refundable amount is.

## History

- 2026-12-21 — first draft, from the comment in #92 and the merged amount rule in #95.
- 2026-12-21 — opened the RFC discussion [#99](https://github.com/nativia-co/passerelle/discussions/99); comments until 2027-01-04.
