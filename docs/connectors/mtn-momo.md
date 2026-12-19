# MTN MoMo connector

Status: **experimental**. Payments through the Collection API (request to pay), payouts through the Disbursement API (transfer).

## Get free sandbox credentials

1. Create an account on the [MTN MoMo developer portal](https://momodeveloper.mtn.com) and subscribe to the **Collections** product. Copy its primary key: this is `MTN_MOMO_SUBSCRIPTION_KEY`.
2. Create a sandbox API user and API key with the provisioning API (replace `<uuid>` with a UUID you generate and `<key>` with your subscription key):

```bash
curl -X POST https://sandbox.momodeveloper.mtn.com/v1_0/apiuser \
  -H "X-Reference-Id: <uuid>" -H "Ocp-Apim-Subscription-Key: <key>" \
  -H "Content-Type: application/json" -d '{"providerCallbackHost": "example.com"}'

curl -X POST https://sandbox.momodeveloper.mtn.com/v1_0/apiuser/<uuid>/apikey \
  -H "Ocp-Apim-Subscription-Key: <key>"
```

The UUID is `MTN_MOMO_API_USER`; the returned `apiKey` is `MTN_MOMO_API_KEY`.

3. Start Passerelle:

```bash
MTN_MOMO_SUBSCRIPTION_KEY=... MTN_MOMO_API_USER=... MTN_MOMO_API_KEY=... \
MTN_MOMO_TARGET_ENVIRONMENT=sandbox PASSERELLE_API_KEY=$(openssl rand -hex 24) \
node packages/passerelle/dist/cli.js start
```

The sandbox only accepts the `EUR` currency. Any number succeeds, except [MTN's test numbers](https://momodeveloper.mtn.com/api-documentation/testing):

| Phone | Passerelle |
| --- | --- |
| `+46733123450`, `+46733123461` | `failed` / `operator_error`. MTN's generic error, often a lack of funds |
| `+46733123451` | `failed` / `rejected_by_user` |
| `+46733123452` | `expired` / `timeout` |
| `+46733123453` | stays `pending`, then `unconfirmed` |
| `+46733123454` | `succeeded`, after about a minute |
| `+46733123455`, `+46733123457` | `failed` / `invalid_account` |
| `+46733123456` | `failed` / `limit_exceeded` |
| `+46733123462` | `failed` / `operator_unavailable` |
| `+46733123463` | `failed` / `operator_error`. Often a customer who did not confirm in 5 minutes |

## Payouts (Disbursement)

MTN sells payouts as a separate product, **Disbursements**, with its own subscription key, API user and API key. Without them, the connector collects payments and `POST /v1/payouts` answers `operator_not_supported`.

1. On the developer portal, subscribe to the **Disbursements** product too. Its primary key is `MTN_MOMO_DISBURSEMENT_SUBSCRIPTION_KEY`.
2. Create a second API user and API key with the same provisioning calls as above, sent with this key: they are `MTN_MOMO_DISBURSEMENT_API_USER` and `MTN_MOMO_DISBURSEMENT_API_KEY`.
3. Add the three variables to the ones above and restart Passerelle.

A payout is an MTN transfer (`POST /disbursement/v1_0/transfer`) from your disbursement account to the customer's number. It works like a payment:

- The `X-Reference-Id` is derived from the payout id, so a retried payout can never send the money twice: MTN refuses a second transfer with the same reference.
- The `description` is what the customer reads in their MoMo history (MTN's payee note), cleaned like a payment's message. The payout id goes in the note on your side.
- `insufficient_funds` on a payout means **your** disbursement balance is too low, not the customer's: the `failure_message` says "Your MTN disbursement balance is too low". Top up the disbursement account and send a new payout.

In the sandbox, a transfer to any number succeeds, except MTN's test numbers. Verified on 2026-12-19:

| Payee phone | MTN reason | Passerelle |
| --- | --- | --- |
| `+46733123450`, `+46733123462` | `INTERNAL_PROCESSING_ERROR` | `failed` / `operator_error` |
| `+46733123451` | `APPROVAL_REJECTED` | `failed` / `rejected_by_user` |
| `+46733123452` | `EXPIRED` | `expired` / `timeout` |
| `+46733123453` | stays `PENDING` | stays `pending`, then `unconfirmed` |
| `+46733123454` | `SUCCESSFUL` after about 40 seconds | `succeeded` |
| `+46733123455` | `NOT_ENOUGH_FUNDS` | `failed` / `insufficient_funds`: your balance is too low |
| `+46733123456` | `PAYER_LIMIT_REACHED` | `failed` / `limit_exceeded` |
| `+46733123457`, `+46733123458` | `PAYEE_NOT_FOUND`, `NOT_ALLOWED` | `failed` / `invalid_account` |
| `+46733123459`, `+46733123460`, `+46733123461` | `NOT_ALLOWED_TARGET_ENVIRONMENT`, `INVALID_CALLBACK_URL_HOST`, `INVALID_CURRENCY` | `failed` / `operator_error` |
| `+46733123463` | `SERVICE_UNAVAILABLE` | `failed` / `operator_unavailable` |

In production, MTN only accepts Disbursement calls from the public IP addresses you declared to your MTN account manager. Any other address gets HTTP 403.

## Production

MTN gives you production credentials and a `X-Target-Environment` value (for example `mtncameroon`) after signing a merchant agreement in your country. Set `MTN_MOMO_TARGET_ENVIRONMENT` to that value; the connector then uses `https://proxy.momoapi.mtn.com` and accepts `XAF` by default.

## Known limits

- Status is obtained by polling; MTN callbacks are not used yet. MTN sends a callback only once and recommends polling anyway.
- MTN refuses a `description` with quotes, `!`, `?`, `(`, `)`, `&`, `°`, `€` or emoji. Passerelle replaces them with a space in the message the customer sees; letters with accents are kept.
- Payments verified on 2026-12-16 against MTN's sandbox: every case in the payments table, the same reference sent twice, wrong keys. Payouts verified on 2026-12-19 against MTN's sandbox: every case in the payouts table, the same payout sent twice (MTN answers 409, the connector treats it as already received, and the transfer is found by our id), a wrong key. Nothing is tested in production yet.
- Refunds are not supported yet.
