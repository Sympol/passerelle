# Paystack connector

Status: **experimental**. Mobile money payments through a [Paystack](https://paystack.com) account, with its Charge API (`mobile_money`) and transaction verification by reference. Cards, bank transfers, payouts and refunds are out of scope: Passerelle does mobile money.

This connector follows [writing an aggregator connector](writing-an-aggregator-connector.md), like the [Flutterwave connector](flutterwave.md).

**Not tested against a live Paystack account.** It was written from Paystack's documentation and mocked responses only. Phone format and provider slugs in particular need a sandbox run before you rely on them.

## What it covers

| Country | Currency | Operators | Paystack `provider` |
| --- | --- | --- | --- |
| Ghana (`GH`) | GHS | MTN MoMo (`mtn`), AirtelTigo (`atl`) | `mtn`, `atl` |
| Kenya (`KE`) | KES | M-Pesa | `mpesa` |

This table comes from [`design/connectors/connectors.json`](../../design/connectors/connectors.json), the single source the connector reads.

## Flow

1. `POST /v1/payments` with the operator, as usual (`"operator": "mtn_momo"`).
2. Passerelle sends a charge to Paystack. Our id is sent as Paystack's `reference` with each `_` replaced by `-` (Paystack only allows letters, digits, `-`, `.` and `=`): `pay_01J...` becomes `pay-01J...`.
3. The customer confirms the prompt on their phone.
4. Passerelle asks Paystack for the status by that reference until it is final. Before it reports success, it checks that the **currency** is the one you asked and that the **amount** is at least the amount you asked; a lower amount or another currency is reported as `failed`. Then it sends your signed webhook.

If Paystack's answer to the charge is lost (timeout, cut connection), Passerelle looks the transaction up by reference instead of reporting a failure that may be false ([ADR 0014](../adr/0014-state-machine-v2.md)). A reused reference is refused by Paystack (`duplicate_reference`). The connector treats that refusal as a lost answer, not a failure: the engine looks the transaction up by reference. The connector does not set `idempotentInitiate`, because Paystack does not document that refusal for `/charge`, and Passerelle never retries a charge on its own.

A payment Paystack does not know yet stays `pending`. Statuses Paystack does not document as final (`abandoned`, `ongoing`, `queued`, `processing`...) also stay `pending`. At the end of its delay (5 minutes by default), a payment that is still `pending` becomes `unconfirmed`, and Passerelle keeps checking it for 24 hours by default ([ADR 0014](../adr/0014-state-machine-v2.md)). Passerelle never sets `expired` on its own.

## Configuration

| Variable | |
| --- | --- |
| `PAYSTACK_SECRET_KEY` | Secret key from the Paystack dashboard, Settings > API keys & webhooks. `sk_test_...` is the test mode |
| `PAYSTACK_COUNTRY` | `GH` or `KE` |
| `PAYSTACK_OPERATORS` | Optional, comma separated (`mtn_momo,airtel_money`). Empty: every operator of the country |
| `PAYSTACK_CUSTOMER_EMAIL` | Paystack requires an email on every charge, and Passerelle does not ask your customers for one. Give an address you own |

If you also configure a direct connector for an operator, or a Flutterwave connector, that one carries the operator and Paystack carries the others.

From code:

```ts
import { paystackConnectors } from '@nativia/passerelle-connectors';

const connectors = paystackConnectors({
  secretKey: process.env.PAYSTACK_SECRET_KEY!,
  country: 'GH',
  customerEmail: 'payments@example.com',
}); // one connector for MTN MoMo, one for AirtelTigo
```

## Test mode

Use an `sk_test_...` key: the connector reports `livemode: false`. Use simulator or test numbers only, never real customer phones in tests.

## Known limits

- Mobile money only. Payouts and refunds are refused with a non retryable error.
- Not tested against a live Paystack account yet. The phone follows Paystack's examples: local form for Ghana (`0540000000`), with the country code and `+` for Kenya (`+254722000000`). A sandbox run should confirm both the phone format and the provider slugs (`mtn`, `atl`, `mpesa`).
- `currency` is sent with each charge; the public OpenAPI description of `POST /charge` does not list it, so check it in a sandbox run.
- The failure reasons are matched on Paystack's free text (`gateway_response`); unknown reasons become `operator_error`.
