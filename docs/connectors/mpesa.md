# M-Pesa connector

Status: **experimental**. Payments through Safaricom **Daraja M-Pesa Express** (STK push, Kenya): the customer gets a prompt on their phone and enters their PIN.

## Get free sandbox credentials

1. Create an account on the [Safaricom Daraja portal](https://developer.safaricom.co.ke) and an app with **M-Pesa Express (Lipa Na M-Pesa Online)**.
2. Copy the app's **consumer key** and **consumer secret** into `MPESA_CONSUMER_KEY` and `MPESA_CONSUMER_SECRET`.
3. The sandbox short code is `174379`; copy its test **passkey** from the M-Pesa Express simulator page into `MPESA_PASSKEY`.
4. Daraja requires a public HTTPS `MPESA_CALLBACK_URL`. Passerelle polls the status, so any valid HTTPS URL works.

```bash
MPESA_CONSUMER_KEY=... MPESA_CONSUMER_SECRET=... MPESA_SHORTCODE=174379 MPESA_PASSKEY=... \
MPESA_CALLBACK_URL=[https://your-shop.example/mpesa](https://your-shop.example/mpesa) PASSERELLE_API_KEY=$(openssl rand -hex 24) \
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
| others | `failed` / `operator_error` |

## Known limits

* B2C payouts are on the roadmap.
* Daraja has no idempotency key: if the network drops right after an STK push is sent, a retry can send a second prompt (the customer still has to confirm each one).
* **Sandbox verification (2026-12-16, [@daniel-oyoo](https://github.com/daniel-oyoo)):** Tested against Safaricom's Daraja sandbox (short code `174379`):
* **Verified flows:** OAuth token generation, STK push initiation, Passerelle idempotency enforcement, minor-unit validation (`amount` must be a multiple of `100`, where `100` = `1 KES`), `ResultCode: 1037` (`expired` / `timeout`) polling resolution using the virtual test number (`+254708374149`), and live-handset STK prompt delivery (`ResultCode: 0` and `1032` callbacks).
* **Live MSISDN sandbox behavior:** Using a real Safaricom number against sandbox `174379` temporarily deducts real funds from the user's M-Pesa wallet into the sandbox account (refunded later by Safaricom).
* **In-flight STK Query polling:** While an STK prompt is still awaiting user input on a live handset, Daraja's `/mpesa/stkpushquery/v1/query` endpoint returns `"The transaction is still under processing"` (`500.001.1001`); polling currently treats this non-terminal response as `failed` (`operator_error`) before the user approves (`0`) or cancels (`1032`).