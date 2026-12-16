# Orange Money connector

Status: **experimental**. Payments through the Orange Money **Web Payment** API (the customer confirms on an Orange page). Payouts are not offered by this API.

## Flow

1. `POST /v1/payments` with `"operator": "orange_money"` (or a Cameroonian Orange number).
2. The response has `next_action.url`: open it in a browser or a WebView so the customer enters their Orange Money PIN.
3. Passerelle follows the status and sends `payment.succeeded`, `payment.failed` or `payment.expired`.

## Get sandbox access

Orange keeps this API, tests included, for [Orange Money merchants](https://developer.orange.com/apis/om-webpay/faq) and the companies that integrate for them. Without a merchant account, build with the simulator: it needs no contract. In Senegal, [another API](orange-money-senegal.md) has a free sandbox.

1. Become an Orange Money merchant with Orange in your country.
2. Create an account on [Orange Developer](https://developer.orange.com) and [ask for access](https://developer.orange.com/products/payment/apply-orange-money/) to **Orange Money Web Payment**. The local team answers you.
3. Once accepted, choose the `dev` (sandbox) environment. Copy the app's **Authorization header** (the part after `Basic `) into `ORANGE_MONEY_AUTHORIZATION`, and the **merchant key** into `ORANGE_MONEY_MERCHANT_KEY`.
4. Keep `ORANGE_MONEY_COUNTRY=dev`. The sandbox uses the test currency `OUV`; Passerelle sends it for you and accepts `XAF` and `XOF` requests.

```bash
ORANGE_MONEY_AUTHORIZATION=... ORANGE_MONEY_MERCHANT_KEY=... ORANGE_MONEY_COUNTRY=dev \
PASSERELLE_RETURN_URL=https://your-shop.example/thanks PASSERELLE_API_KEY=$(openssl rand -hex 24) \
node packages/passerelle/dist/cli.js start
```

## Production

Orange activates your merchant account per country. Set `ORANGE_MONEY_COUNTRY` to the code Orange gives you (`cm`, `ci`, `sn`, `ml`...). The default currency follows the country (`XAF` for Cameroon, `XOF` for UEMOA countries).

## Known limits

- Status is obtained by polling; Orange notifications are not used yet.
- Tested with mocked responses based on Orange's documentation. If you are a merchant with access, a report from a real sandbox run is [very welcome](https://github.com/nativia-co/passerelle/issues/5).
- Orange Money Cameroon also exposes a separate "MP" API for USSD push payments: a connector for it is a [good first contribution](https://github.com/nativia-co/passerelle/issues).
