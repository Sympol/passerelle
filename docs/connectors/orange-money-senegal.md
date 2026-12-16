# Orange Money Senegal connector

Status: **experimental**. Payments through the **QR Code** API of Orange Sonatel: the customer confirms in Max it, Orange's app. Senegal and `XOF` only. Payouts are not available yet.

For the other countries, see [Orange Money](orange-money.md). A server has one Orange Money connector: this one or the other.

## Flow

1. `POST /v1/payments` with `"operator": "orange_money"`, `"currency": "XOF"` and a `+221` number. Only this number can pay.
2. The response has `next_action.url`. Open it on the customer's phone: it launches Max it. On a computer, show it as a QR code to scan.
3. Passerelle follows the payment and sends `payment.succeeded`, `payment.failed` or `payment.expired`.

If the customer refuses or the payment fails, the link can be opened again while it lives (5 minutes by default), so Passerelle waits before it reports a failure. An abandoned payment becomes `unconfirmed` after 5 minutes, then `expired` 5 minutes later.

## Get free sandbox credentials

1. Create an account on the [Orange Sonatel API portal](https://developer.orange-sonatel.com/user/auth/register): a company name, an email and a password. No contract.
2. Create an application with the **Qr Code - Om** service. Its page shows the **Clé ID** (`ORANGE_MONEY_SN_CLIENT_ID`) and the **Clé secret** (`ORANGE_MONEY_SN_CLIENT_SECRET`).
3. Ask for a test merchant and a test customer. They last 4 hours, then ask again:

```bash
TOKEN=$(curl -s -X POST https://api.sandbox.orange-sonatel.com/oauth/v1/token \
  -d grant_type=client_credentials \
  -d client_id=$ORANGE_MONEY_SN_CLIENT_ID -d client_secret=$ORANGE_MONEY_SN_CLIENT_SECRET \
  | sed 's/.*"access_token" *: *"\([^"]*\)".*/\1/')

curl -H "Authorization: Bearer $TOKEN" \
  "https://api.sandbox.orange-sonatel.com/api/assignments/v1/partner/sim-cards?nbMerchants=1&nbCustomers=1"
```

The `merchantCode` of the merchant is `ORANGE_MONEY_SN_MERCHANT_CODE`.

4. Start Passerelle:

```bash
ORANGE_MONEY_SN_CLIENT_ID=... ORANGE_MONEY_SN_CLIENT_SECRET=... \
ORANGE_MONEY_SN_MERCHANT_CODE=... ORANGE_MONEY_SN_MERCHANT_NAME="My shop" \
PASSERELLE_API_KEY=$(openssl rand -hex 24) \
node packages/passerelle/dist/cli.js start
```

`PASSERELLE_RETURN_URL` and `PASSERELLE_CANCEL_URL` are optional: where the app sends the customer afterwards.

## Production

Send your company documents from the portal (trade register, NINEA, identity documents). Once Orange accepts them, use your real merchant code and set `ORANGE_MONEY_SN_ENVIRONMENT=production`.

## Known limits

- **Check your merchant code.** Orange creates the link even when the code does not exist.
- Orange answers HTTP 500 when the merchant name has more than 30 characters (`&` counts for five). Passerelle cuts it.
- The operator is not guessed from a Senegalese number yet ([#12](https://github.com/nativia-co/passerelle/issues/12)): send `"operator": "orange_money"`.
- Status is obtained by polling; Orange notifications are not used yet.
- Verified on 2026-12-16 against the sandbox: access, link creation, search by reference, a payment started and not confirmed, a link nobody paid, wrong keys. **Not verified:** a customer who pays, refuses, or opens an expired link in the app: we found no way to do it with a test customer. These cases follow Orange's documentation. Not tested in production yet.
