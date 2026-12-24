# Writing a connector

[Français](fr/ecrire-un-connecteur.md)

A connector translates the Open Mobile Money API into one operator's API. The engine takes care of everything else: validation, idempotency, retries, status polling, expiry and webhooks.

Connecting through an aggregator (one account that reaches several operators, like Flutterwave)? Read this page, then [writing an aggregator connector](connectors/writing-an-aggregator-connector.md).

## 1. Implement the interface

Create `packages/connectors/src/<operator>/index.ts`:

```ts
import type { Connector, ConnectorRequest, ConnectorResult } from '@nativia/passerelle-core';
import { ConnectorError, toMajorString } from '@nativia/passerelle-core';

export class WaveConnector implements Connector {
  readonly operator = 'wave' as const;
  readonly name = 'Wave (Senegal)';
  readonly livemode = true;
  readonly currencies = ['XOF'] as const;
  readonly supportsPayouts = false;

  async initiate(req: ConnectorRequest): Promise<ConnectorResult> {
    // Call the operator. Use req.id as the external reference so retries are safe.
    // Return { operatorReference, status: 'pending' } when the customer must confirm.
  }

  async getStatus(req: ConnectorRequest, operatorReference: string): Promise<ConnectorResult> {
    // Map the operator status to 'pending' | 'succeeded' | 'failed' | 'expired'.
    // Answer 'pending' whenever the operator has not decided: never guess a failure (ADR 0014).
    // and its error codes to a FailureCode.
  }
}
```

## 2. Rules

- **Idempotent initiation.** If the operator accepts a client reference, derive it from `req.id` (see `uuidFrom` in the MTN connector) and set `readonly idempotentInitiate = true`. Leave it out when the operator cannot deduplicate: the engine then never retries a failed initiation, because a retry could charge twice.
- **Amounts.** `req.amount` is in the ISO 4217 minor unit. Use `toMajorString(req.amount, req.currency)` for APIs that take a decimal string, `toWholeMajor` for APIs that refuse cents.
- **Retryable or not.** Throw `new ConnectorError(message, true)` for network errors, HTTP 5xx and 429; `false` for anything that will fail again. Use the shared `send()` and `unexpected()` from `../http.js`: they do this for you.
- **Lost answers.** A timeout or a connection cut after sending means the operator may have the transaction. `send()` marks those errors `maybeReceived`. So can a 5xx answer to a request that makes the operator debit, prompt or pay someone on its own: pass `{ movesMoney: true }` to `unexpected()` for that request, not for tokens, status checks or requests that only return a link. If the operator can look a transaction up by your reference, implement `findByRequestId(req)` (return `null` when it has none): the engine then keeps the transaction `pending` and asks, instead of reporting a failure that may be false. It fails the transaction only if the operator still has none 2 minutes after the last attempt (for a payout, at the end of its delay). An error that is not a `ConnectorError`, such as a JSON answer cut halfway, counts as a lost answer too: throw a `ConnectorError` for anything you refuse yourself. `TokenCache` (tokens) and `linkFrom` (payment links) do it for you. Test it with the simulator's `0010` scenario.
- **Links that expire.** When the operator gives a payment link, make it die at `req.expiresAt`, the moment Passerelle stops waiting (see the Orange Money Senegal connector).
- **Normalized failures.** Map every operator reason to a `FailureCode` and keep the original text in `failureMessage`.
- **No secrets in logs**, and no PIN ever.
- **Injectable `fetch`** in the config, so tests run without network.

## 3. Test it

Add `packages/connectors/src/<operator>/<operator>.test.ts` with a mocked `fetch` (copy `mtn-momo/mtn-momo.test.ts`). Cover: success, each failure reason, retryable versus final errors, and the exact request the operator expects.

## 4. Wire it

Declare it in [`design/connectors/connectors.json`](../design/connectors/connectors.json) and run `npm run codegen`. Export it from `packages/connectors/src/index.ts`, read its environment variables in `packages/passerelle/src/cli.ts`, add them to `.env.example`, and write `docs/connectors/<operator>.md` explaining how to get sandbox credentials.
