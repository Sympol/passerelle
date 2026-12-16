# MTN MoMo connector

Status: **experimental**. Collections (request to pay) only. Payouts (Disbursement API) are on the roadmap.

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

## Production

MTN gives you production credentials and a `X-Target-Environment` value (for example `mtncameroon`) after signing a merchant agreement in your country. Set `MTN_MOMO_TARGET_ENVIRONMENT` to that value; the connector then uses `https://proxy.momoapi.mtn.com` and accepts `XAF` by default.

## Known limits

- Status is obtained by polling; MTN callbacks are not used yet.
- MTN refuses a `description` with quotes, `!`, `?`, `(`, `)`, `&`, `°`, `€` or emoji. Passerelle replaces them with a space in the message the customer sees; letters with accents are kept.
- Verified on 2026-12-16 against MTN's sandbox: every case above, the same reference sent twice, wrong keys. Not tested in production yet.
