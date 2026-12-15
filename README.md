<div align="center">

# Passerelle

**One open source API for mobile money in Africa.**
MTN MoMo, Orange Money, Wave, M-Pesa, Airtel Money, Moov Money: one integration, one webhook format, and a local simulator so you can build without an operator account.

[![CI](https://github.com/nativia-co/passerelle/actions/workflows/ci.yml/badge.svg)](https://github.com/nativia-co/passerelle/actions/workflows/ci.yml)
[![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

[Français](README.fr.md) · [Quick start](#quick-start) · [Simulator](#the-simulator) · [API](#api) · [Roadmap](#roadmap) · [Contributing](CONTRIBUTING.md)

</div>

---

## Why

Mobile money moved more than 2,000 billion dollars in 2025, and most of Africa pays with a phone, not a card. Yet integrating it is still painful:

- every operator has its own API, its own webhook format and its own sandbox, country by country;
- sandboxes are unstable or need a merchant contract before you can write a single line;
- silent failures, double debits and reconciliation eat whole sprints;
- the shortcut is a closed aggregator that takes a cut of every transaction and locks you in.

**Passerelle** ("gateway" in French) is the open source layer in between. You talk to one API; Passerelle talks to the operators. It is software you host yourself: it never holds funds.

## Features

- **One API** for payments (collect) and payouts (send), normalized statuses and failure codes.
- **Local simulator** of every operator, with a dashboard: test insufficient funds, wrong PIN, timeouts, flaky operator APIs and duplicate webhooks, offline.
- **Signed webhooks** (HMAC-SHA256, replay protection) delivered at least once with automatic retries.
- **Idempotency keys** on every write, so a retried request never charges twice.
- **Automatic status tracking**: Passerelle follows each transaction with backoff until it succeeds, fails or expires.
- **Operator detection** from the phone number (Cameroon today, more countries welcome).
- **Zero runtime dependencies**, Node.js 20+, a single Docker image.

## Quick start

```bash
git clone https://github.com/nativia-co/passerelle.git
cd passerelle
npm install
npm run dev
```

Open the dashboard at http://localhost:8787, or call the API:

```bash
curl -s http://localhost:8787/v1/payments \
  -H "Authorization: Bearer sk_test_passerelle" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: order-42" \
  -d '{"amount": 500, "currency": "XAF", "phone": "+237670000000", "reference": "order-42"}'
```

```json
{
  "id": "pay_01JF8Z3K7Q2X...",
  "object": "payment",
  "amount": 500,
  "currency": "XAF",
  "operator": "mtn_momo",
  "phone": "+237670000000",
  "status": "pending",
  "reference": "order-42",
  "livemode": false
}
```

Three seconds later the simulated customer confirms, the payment becomes `succeeded`, and Passerelle sends a `payment.succeeded` webhook.

To receive webhooks on your app:

```bash
npm run build
node dist/src/cli/index.js dev --forward-to http://localhost:3000/webhooks
```

With Docker:

```bash
docker build -t passerelle .
docker run -p 8787:8787 passerelle
```

> An npm package (`npx @nativia/passerelle dev`) is coming with the first release.

## The simulator

Like test card numbers, **the last four digits of the phone number** choose what the simulated operator does:

| Number ends with | Scenario | Result |
| --- | --- | --- |
| `0000` (or anything else) | success | `succeeded` after 3 s |
| `0001` | insufficient funds | `failed` / `insufficient_funds` |
| `0002` | customer declines or wrong PIN | `failed` / `rejected_by_user` |
| `0003` | customer never answers | `expired` / `timeout` |
| `0004` | operator API errors twice | retried, then `succeeded` |
| `0005` | duplicate webhook | `succeeded`, webhook sent twice |
| `0006` | no mobile money account | `failed` / `invalid_account` at once |
| `0007` | limit reached | `failed` / `limit_exceeded` |
| `0008` | network congestion | `succeeded` after 20 s |
| `0009` | manual | stays `pending` until you click Approve or Decline in the dashboard |

`+237670000001` is an MTN Cameroon number that always fails for insufficient funds. Run `passerelle scenarios` to list them.

## API

All endpoints need `Authorization: Bearer <API key>`. Amounts are integers in the smallest currency unit (`500` XAF is 500 FCFA). The full contract is in [spec/openapi.yaml](spec/openapi.yaml).

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/v1/payments` | Ask a customer to pay (they confirm on their phone) |
| `GET` | `/v1/payments/:id` | Get a payment |
| `GET` | `/v1/payments` | List recent payments |
| `POST` | `/v1/payments/:id/refresh` | Ask the operator for the latest status now |
| `POST` | `/v1/payouts` | Send money to a phone number |
| `GET` | `/v1/payouts/:id` | Get a payout |
| `GET` | `/v1/operators` | List configured operators |
| `GET` | `/health` | Health check, no auth |

Request body for payments and payouts:

| Field | Type | |
| --- | --- | --- |
| `amount` | integer | required |
| `currency` | string | required, ISO 4217 (`XAF`, `XOF`, `KES`...) |
| `phone` | string | required, international format |
| `operator` | string | `mtn_momo`, `orange_money`, `wave`, `mpesa`, `airtel_money`, `moov_money`; guessed from the number when possible |
| `reference` | string | your order or invoice id |
| `description` | string | shown to the customer when the operator allows it |
| `metadata` | object | string values, returned as is |

Statuses: `pending` → `succeeded` | `failed` | `expired`. Failure codes: `insufficient_funds`, `rejected_by_user`, `invalid_account`, `limit_exceeded`, `operator_unavailable`, `operator_error`, `timeout`.

### Webhooks

Events: `payment.succeeded`, `payment.failed`, `payment.expired`, and the same for `payout.*`. Each request carries a `Passerelle-Signature: t=<timestamp>,v1=<hmac>` header. Verify it with the raw body:

```js
import { verifySignature } from '@nativia/passerelle';

app.post('/webhooks', express.raw({ type: 'application/json' }), (req, res) => {
  const body = req.body.toString('utf8');
  if (!verifySignature(body, req.get('passerelle-signature'), process.env.PASSERELLE_WEBHOOK_SECRET)) {
    return res.sendStatus(400);
  }
  const event = JSON.parse(body);
  // Delivery is at least once: deduplicate on event.id
  res.sendStatus(200);
});
```

A dependency free receiver is in [examples/webhook-receiver.mjs](examples/webhook-receiver.mjs).

## Going live

`passerelle start` reads its configuration from environment variables (see [.env.example](.env.example)). Connectors available today:

| Operator | Countries | Payments | Payouts | Status |
| --- | --- | --- | --- | --- |
| Simulator | all | ✅ | ✅ | stable |
| MTN MoMo | Cameroon, then all MTN markets | ✅ | 🔜 | experimental, [setup guide](docs/connectors/mtn-momo.md) |
| Orange Money | Cameroon, Senegal, Côte d'Ivoire | 🔜 | 🔜 | help wanted |
| Wave | Senegal, Côte d'Ivoire | 🔜 | 🔜 | help wanted |
| M-Pesa (Daraja) | Kenya | 🔜 | 🔜 | help wanted |
| Airtel Money | East Africa | 🔜 | 🔜 | help wanted |

Writing a connector is about 150 lines: see [docs/writing-a-connector.md](docs/writing-a-connector.md).

## Roadmap

- [x] Core engine: routing, idempotency, status tracking, signed webhooks with retries
- [x] Local simulator with 10 scenarios and a dashboard
- [x] MTN MoMo collections (experimental)
- [ ] Orange Money Cameroon
- [ ] Refunds and payouts on real connectors
- [ ] Persistent storage (SQLite, PostgreSQL)
- [ ] npm package and published Docker image
- [ ] Android (Kotlin) SDK with a ready made, accessible payment sheet
- [ ] Flutter SDK, then iOS and React Native
- [ ] Wave, M-Pesa, Airtel Money, Moov Money connectors
- [ ] French and English docs site, "First payment in 10 minutes" tutorial

Open an issue to tell us which operator and country you need first.

## Security

Passerelle handles payment flows. Please report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md). Passerelle stores no card data, no PIN and no funds.

## Contributing

Contributions of every size are welcome: a connector for your country, a fix, a translation, a test. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and the issues labeled `good first issue`.

## License

[Apache 2.0](LICENSE). Built in Cameroon by [Nativia](https://nativia.co) and contributors.
