# Passerelle for JavaScript and TypeScript

The JavaScript client for [Passerelle](https://github.com/nativia-co/passerelle), the open source API for mobile money in Africa: ask a customer to pay, send money, refund, and read signed webhooks. Fully typed, for any Node.js backend: Express, Next.js, NestJS, Fastify...

> **Status: preview.** The API can still change before 1.0.

## Install

```bash
npm install @nativia/passerelle-client
```

On npm from version 0.5.0. It needs Node.js 22 or newer, and nothing else than Passerelle's own core.

This package calls a Passerelle server that runs somewhere else. To run the server inside your own Node.js app, take [`@nativia/passerelle`](https://www.npmjs.com/package/@nativia/passerelle).

## Ask a customer to pay

```ts
import { Passerelle } from '@nativia/passerelle-client';

const passerelle = new Passerelle('http://localhost:8787', 'sk_test_passerelle'); // the local simulator

const payment = await passerelle.createPayment({
  amount: 15000, //               15 000 FCFA, in the currency's minor unit
  currency: 'XAF',
  phone: '+237670000000',
  reference: 'CMD-1042',
  idempotencyKey: 'CMD-1042-1', // this order, first try
});

payment.status; //      'pending': the customer confirms on their phone
payment.next_action; // a page to open, with Wave and Orange Money
```

The final status comes by webhook. `await passerelle.getPayment(payment.id)` reads it at any time.

The secret key stays on your server. Never use this client in a page or an app: with Next.js, call it from a route handler, a server action or a server component.

## One key per try

The idempotency key keeps you from charging twice when a call is cut or a form is sent twice: the same key with the same arguments gives back the first payment.

That holds for a payment that failed too. When the customer tries again, after a refusal or with another number, change the key: `CMD-1042-2`.

Without a key, the client makes a random one for each call.

## When a call fails

| Error | What happened | What to do |
| --- | --- | --- |
| `NetworkError` | No answer. The payment may exist | Call again with the same arguments and `error.idempotencyKey` |
| `ApiError`, `status` 4xx | Refused, nothing was created. `type` and `param` say why | Fix the call. On `idempotency_conflict`, the first call may still be running: wait, then call again |
| `ApiError`, `type` `'operator_error'`, `status` 502 | The operator could not be reached, nothing was created | Offer another operator, or try later |
| `ApiError`, any other 5xx | An error in Passerelle, or in a proxy in front of it. The payment may exist | Call again with the same arguments and `error.idempotencyKey` |

Both extend `PasserelleError`.

## Receive webhooks

The signature covers the body exactly as it was sent: give the raw body, before any JSON parsing.

With Express:

```ts
import express from 'express';
import { SignatureError, webhook } from '@nativia/passerelle-client';

// Before any app.use(express.json()), which would parse the body first.
app.post('/passerelle/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  try {
    const event = webhook.parse(req.body, req.get('Passerelle-Signature'), process.env.PASSERELLE_WEBHOOK_SECRET!);
    if (event.type === 'payment.succeeded') await markAsPaid(event.data.reference);
    res.sendStatus(204);
  } catch (error) {
    res.sendStatus(error instanceof SignatureError ? 400 : 500);
  }
});
```

With Next.js, in `app/passerelle/webhook/route.ts`:

```ts
import { SignatureError, webhook } from '@nativia/passerelle-client';

export async function POST(request: Request) {
  try {
    const event = webhook.parse(
      await request.text(),
      request.headers.get('Passerelle-Signature'),
      process.env.PASSERELLE_WEBHOOK_SECRET!,
    );
    if (event.type === 'payment.succeeded') await markAsPaid(event.data.reference);
    return new Response(null, { status: 204 });
  } catch (error) {
    return new Response(null, { status: error instanceof SignatureError ? 400 : 500 });
  }
}
```

- The same event can arrive more than once. Marking an order as paid twice is harmless; for anything else, such as sending a parcel, remember each `event.id` you handled.
- `payment.unconfirmed` is not a failure: do not deliver, do not cancel, wait for the final event.
- Passerelle sends an event again when your server does not answer a 2xx within 10 seconds, for 72 hours. An event can still be missed, for example when your server stays down longer: when you have not heard about a transaction in time, read it with `getPayment`, `getPayout` or `getRefund`.
- To replace a secret, pass the old and the new one in an array until the change is done.

## What you get back

The JSON of the API as it is, with its types: `Transaction` for payments, payouts and refunds, `Event`, `Transition`, `Checkout`. Field names are those of the API, in snake case, and dates are ISO 8601 text. That JSON is also what the Android, iOS, Flutter and React Native sheets expect from your backend: `Response.json(payment)` is enough.

Passerelle can add an operator or a failure code without a new version of the API. Keep a `default` case when you `switch` on one.

Every call is in [`operations.generated.ts`](https://github.com/nativia-co/passerelle/blob/main/packages/client/src/operations.generated.ts), with the same names as in [spec/openapi.yaml](https://github.com/nativia-co/passerelle/blob/main/spec/openapi.yaml).

## Test your integration

Run the simulator, which plays every operator. The last four digits of the number choose what happens: `0000` pays, `0001` lacks funds, `0005` sends the webhook twice.

```bash
npx @nativia/passerelle dev --forward-to http://localhost:3000/passerelle/webhook
```

`webhook.sign(body, secret)` writes a valid signature for your own tests. `new Passerelle(url, key, { fetch })` replaces the network with a function of yours.

## Develop

`models.generated.ts` and `operations.generated.ts` come from `spec/openapi.yaml`: change it, then run `npm run codegen` from the repository root. `npm test` runs every call against a real server.
