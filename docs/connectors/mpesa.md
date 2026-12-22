# M-Pesa connector

Status: **experimental**. Payments through Safaricom **Daraja M-Pesa Express** (STK push, Kenya): the customer gets a prompt on their phone and enters their PIN.

## Get free sandbox credentials

1. Create an account on the [Safaricom Daraja portal](https://developer.safaricom.co.ke) and an app with **M-Pesa Express (Lipa Na M-Pesa Online)**.
2. Copy the app's **consumer key** and **consumer secret** into `MPESA_CONSUMER_KEY` and `MPESA_CONSUMER_SECRET`.
3. The sandbox short code is `174379`; copy its test **passkey** from the M-Pesa Express simulator page into `MPESA_PASSKEY`.
4. Daraja requires a public HTTPS `MPESA_CALLBACK_URL`. Passerelle polls the status, so any valid HTTPS URL works.

```bash
MPESA_CONSUMER_KEY=... MPESA_CONSUMER_SECRET=... MPESA_SHORTCODE=174379 MPESA_PASSKEY=... \
MPESA_CALLBACK_URL=https://your-shop.example/mpesa PASSERELLE_API_KEY=$(openssl rand -hex 24) \
node packages/passerelle/dist/cli.js start

```

Then create a payment in `KES` for a Kenyan number, for example the Daraja test number `+254708374149`.

## Result codes

| Daraja `ResultCode` | Passerelle |
| --- | --- |
| `0` | `succeeded` |
| `1` | `failed` / `insufficient_funds` |
| `1032`, `2001` | `failed` / `rejected_by_user` (cancelled, wrong PIN) |
| `1037`, `1019` | `expired` / `timeout` |
| `2`, `3`, `4`, `8`, `17` | `failed` / `limit_exceeded` |
| `8006` | `failed` / `invalid_account` (M-Pesa account locked) |
| `1001` | `failed` / `operator_unavailable` |
| `1025`, `2028`, `9999` | `failed` / `operator_error` |
| others | stays `pending`, then `unconfirmed`. The code is in the server's log |

## Known limits

* B2C payouts are on the roadmap.
* An HTTP 5xx answer to the STK push is reported as an error, and nothing is kept. Passerelle cannot look an STK push up by its own id, so keeping it would leave the payment open for good, even when the 5xx was a refusal. If a prompt did reach the customer, find the payment in the M-Pesa portal by its `AccountReference`. An accepted push (HTTP 200) whose answer was cut is kept, and ends as `unconfirmed`: settle it the same way.
* Daraja has no idempotency key: if the network drops right after an STK push is sent, a retry can send a second prompt (the customer still has to confirm each one).
* Verified `2026-12-16` against Daraja sandbox (short code `174379`): tested OAuth, STK push initiation, minor-unit handling (`100` minor units = `1 KES`), idempotency behavior, `1037` (`expired` / `timeout`) polling resolution on `+254708374149`, and live-handset STK prompts (`ResultCode: 0` and `1032` callbacks via ngrok); real-MSISDN sandbox deductions were refunded by Safaricom.

