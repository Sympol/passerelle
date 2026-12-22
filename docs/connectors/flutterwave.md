# Flutterwave connector

Status: **experimental**. Mobile money payments through a [Flutterwave](https://flutterwave.com) account, with its v3 direct charge API. Cards, bank transfers and other Flutterwave methods are out of scope: Passerelle does mobile money.

This is the reference **aggregator** connector. If you want to add another aggregator, start from [writing an aggregator connector](writing-an-aggregator-connector.md).

## Why an aggregator

A direct contract with MTN or Orange usually needs a registered company, a KYC review and weeks of waiting. An aggregator account opens much faster, and one account reaches several operators. With this connector you keep the same Passerelle API, webhooks and payment sheets, and the day you sign directly with an operator, you configure that operator's connector instead. Your code does not change.

Passerelle does not route between providers and does not fail over from one to another. Each operator is carried by exactly one connector: the one you configured.

## What it covers

| Country | Currency | Operators | Flutterwave charge |
| --- | --- | --- | --- |
| Cameroon (`CM`) | XAF | MTN MoMo, Orange Money | `mobile_money_franco` |
| Côte d'Ivoire (`CI`) | XOF | MTN MoMo, Orange Money, Moov Money | `mobile_money_franco` |
| Senegal (`SN`) | XOF | Orange Money | `mobile_money_franco` |
| Mali (`ML`) | XOF | Orange Money | `mobile_money_franco` |
| Ghana (`GH`) | GHS | MTN MoMo, AirtelTigo | `mobile_money_ghana` |
| Uganda (`UG`) | UGX | MTN MoMo, Airtel Money | `mobile_money_uganda` |
| Rwanda (`RW`) | RWF | MTN MoMo, Airtel Money | `mobile_money_rwanda` |
| Zambia (`ZM`) | ZMW | MTN MoMo, Airtel Money | `mobile_money_zambia` |
| Kenya (`KE`) | KES | M-Pesa | `mpesa` |
| Tanzania (`TZ`) | TZS | Airtel Money, M-Pesa (Vodacom) | `mobile_money_tanzania` |

This table comes from [`design/connectors/connectors.json`](../../design/connectors/connectors.json), the single source the connector reads. What your own account can use is decided by Flutterwave: check the payment methods enabled in your dashboard.

## Flow

1. `POST /v1/payments` with the operator, as usual (`"operator": "mtn_momo"`).
2. Passerelle sends a charge to Flutterwave with your transaction id as `tx_ref`.
3. Depending on the country, the customer either gets a prompt on their phone (Cameroon, Kenya...) or must open an authorization page (Ghana, Uganda, Rwanda, Zambia, Orange Money in Senegal, and in Côte d'Ivoire when Flutterwave answers with a link). In the second case, the payment has `next_action.url`: open it on the customer's phone.
4. Passerelle asks Flutterwave for the status by `tx_ref` until it is final and checks the **amount and currency** against what you asked (Flutterwave recommends it). The same currency and at least the amount is a success; anything else is `failed` with `operator_error`. Passerelle records the amount you asked, not a higher amount paid. Then it sends your signed webhook.

If Flutterwave's answer to the charge is lost (timeout, cut connection), Passerelle looks the transaction up by `tx_ref` instead of reporting a failure that may be false ([ADR 0014](../adr/0014-state-machine-v2.md)). Flutterwave does not promise to refuse a second charge with the same `tx_ref`, so Passerelle never retries a charge on its own.

## Configuration

| Variable | |
| --- | --- |
| `FLUTTERWAVE_SECRET_KEY` | Secret key from the Flutterwave dashboard, Settings > API keys. `FLWSECK_TEST-...` is the test mode |
| `FLUTTERWAVE_COUNTRY` | Country of your account, from the table above |
| `FLUTTERWAVE_OPERATORS` | Optional, comma separated (`mtn_momo,orange_money`). Empty: every operator of the country |
| `FLUTTERWAVE_CUSTOMER_EMAIL` | Flutterwave requires an email on every charge, and Passerelle does not ask your customers for one. Give an address you own |
| `PASSERELLE_RETURN_URL` | Optional: where the authorization page sends the customer back |

If you also configure a direct connector for an operator (for example `MTN_MOMO_*`), the direct one carries that operator and Flutterwave carries the others.

From code:

```ts
import { flutterwaveConnectors } from '@nativia/passerelle-connectors';

const connectors = flutterwaveConnectors({
  secretKey: process.env.FLUTTERWAVE_SECRET_KEY!,
  country: 'CM',
  customerEmail: 'payments@example.com',
}); // one connector for MTN MoMo, one for Orange Money
```

## Test mode and the simulator

A `FLWSECK_TEST-...` key uses Flutterwave's test mode: no money moves, and authorization pages accept the OTP `123456`. For everything the test mode cannot show (a lost answer, a duplicate webhook, a customer who confirms late), use the Passerelle simulator (`passerelle dev`): it simulates the operators themselves, so a flow built against it works the same through Flutterwave or a direct contract.

## Known limits

- Payments only. Payouts (Flutterwave transfers) and refunds are on the roadmap.
- Status is obtained by polling; Flutterwave webhooks are not used yet.
- When Flutterwave's answer is lost in a country where the customer must open a page, nobody has the link: Flutterwave does not document a way to get it again. The customer cannot pay, and the payment ends `failed` or `unconfirmed`.
- Flutterwave's own sources disagree on some network names. For AirtelTigo in Ghana, its documentation and PHP library say `TIGO` (what this connector sends) and its Node.js library `AIRTELTIGO`. For M-Pesa in Tanzania, its documentation says `Vodafone` and its Node.js library `VODACOM` (what this connector sends). Try these two in test mode first.
- Tested with mocked responses based on Flutterwave's v3 documentation and its official Node.js library. Flutterwave also has a newer v4 API; this connector stays on v3 until v4 is available to every account.
