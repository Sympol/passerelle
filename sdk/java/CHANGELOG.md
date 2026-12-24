## 0.6.0

- README only: `passerelle start` sends a webhook again for 72 hours, instead of a little over an hour. No change in the client.

## 0.5.4

- No change in the SDK: published with Passerelle 0.5.4.

## 0.5.3

- Javadoc and README only: they say what webhook delivery does today. No change in behaviour.

## 0.5.2

- No change in the SDK: published with Passerelle 0.5.2.

## 0.5.1

- First version on Maven Central: `co.nativia:passerelle:0.5.1`. From now on the Java client has the same version as the rest of Passerelle and is published with it.

## 0.2.0 (preview)

First preview of the Java client for Passerelle: Java 11 or newer, no runtime dependency.

- `Passerelle`, one typed method per call of the API: payments, payouts, refunds, transitions,
  operators, the public checkout view, simulator controls and health.
- Immutable request builders `TransactionRequest` and `RefundRequest`; an idempotency key is made
  for you when you have none and is kept on the failure so you can send the same call again.
- Configurable retry policy: `RetryPolicy.none()` (the default), `standard()` (3 attempts,
  exponential backoff with jitter, on a lost connection, 5xx and 429), or your own.
- Errors that say what happened: `ApiException` (status, type, param, category, parsed body),
  `NetworkException` for a lost answer (it also answers `category()`, always `NETWORK`, and
  `retryable()`), `ErrorCategory` for authentication, validation, not found, conflict, operator,
  server, client and unknown failures, each with its retry advice.
- `Webhook.parse` verifies `Passerelle-Signature` in constant time and refuses a webhook that is
  too old; several secrets for rotation, and `Webhook.sign` for your own tests.
- Structured logging through `PasserelleLogger` (`StructuredLogger` on `java.util.logging`):
  request, response, error and duration events; credential headers redacted; no body and no
  secret key ever written.
- Typed models stay forward compatible: an enum value this version does not know is kept as
  text (`EnumValue`), and a field it does not know stays in `raw()`.
- Unit tests (fake transport), integration tests over real HTTP, and simulator scenarios enabled
  by `PASSERELLE_URL`; JaCoCo refuses to build under 80 % line coverage.
- Javadoc: a description on every public member, checked by doclint (`all`) and failing the build
  on a warning.
- Documentation: installation, configuration, examples, error cases, webhooks, logging and a
  production checklist, in [README.md](README.md) and its French translation
  [README.fr.md](README.fr.md).
