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

The sandbox only accepts the `EUR` currency and uses MTN's own test numbers (see the portal's documentation).

## Production

MTN gives you production credentials and a `X-Target-Environment` value (for example `mtncameroon`) after signing a merchant agreement in your country. Set `MTN_MOMO_TARGET_ENVIRONMENT` to that value; the connector then uses `https://proxy.momoapi.mtn.com` and accepts `XAF` by default.

## Known limits

- Status is obtained by polling; MTN callbacks are not used yet.
- Tested with mocked responses based on MTN's documentation. Reports from real sandbox runs are very welcome.
