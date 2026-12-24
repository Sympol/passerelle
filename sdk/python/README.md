# Passerelle for Python

The Python client for [Passerelle](https://github.com/nativia-co/passerelle), the open source API for mobile money in Africa: ask a customer to pay, send money, refund, and read signed webhooks. Fully typed, and no dependency but Python 3.11.

> **Status: preview.** The API can still change before 1.0.

## Install

```bash
pip install nativia-passerelle
```

## Ask a customer to pay

```python
from nativia_passerelle import Passerelle

passerelle = Passerelle("http://localhost:8787", "sk_test_passerelle")  # the local simulator

payment = passerelle.create_payment(
    amount=15000,                  # 15 000 FCFA, in the currency's minor unit
    currency="XAF",
    phone="+237670000000",
    reference="CMD-1042",
    idempotency_key="CMD-1042-1",  # this order, first try
)

payment.status       # Status.PENDING: the customer confirms on their phone
payment.next_action  # a page to open, with Wave and Orange Money
```

The final status comes by webhook. `passerelle.get_payment(payment.id)` reads it at any time.

The client is synchronous. With FastAPI, call it from a `def` route rather than an `async def` one.

## One key per try

The idempotency key keeps you from charging twice when a call is cut or a form is sent twice: the same key with the same arguments gives back the first payment.

That holds for a payment that failed too. When the customer tries again, after a refusal or with another number, change the key: `CMD-1042-2`.

Without a key, the client makes a random one for each call.

## When a call fails

| Exception | What happened | What to do |
| --- | --- | --- |
| `NetworkError` | No answer. The payment may exist | Call again with the same arguments and `error.idempotency_key` |
| `ApiError`, `status` 4xx | Refused, nothing was created. `type` and `param` say why | Fix the call. On `IDEMPOTENCY_CONFLICT`, the first call may still be running: wait, then call again |
| `ApiError`, `type` `ErrorType.OPERATOR_ERROR`, `status` 502 | The operator could not be reached, nothing was created | Offer another operator, or try later |
| `ApiError`, any other 5xx | An error in Passerelle, or in a proxy in front of it. The payment may exist | Call again with the same arguments and `error.idempotency_key` |

Both extend `PasserelleError`.

## Receive webhooks

With Django:

```python
from django.conf import settings
from django.http import HttpResponse, HttpResponseBadRequest
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST
from nativia_passerelle import EventType, SignatureError, webhook


@csrf_exempt  # the signature proves who is calling
@require_POST
def passerelle_webhook(request):
    try:
        event = webhook.parse(
            request.body,
            request.headers.get("Passerelle-Signature"),
            settings.PASSERELLE_WEBHOOK_SECRET,
        )
    except SignatureError:
        return HttpResponseBadRequest()
    if event.type == EventType.PAYMENT_SUCCEEDED:
        Order.objects.filter(reference=event.data.reference).update(paid=True)
    return HttpResponse(status=204)
```

With FastAPI:

```python
import os

from fastapi import FastAPI, HTTPException, Request
from nativia_passerelle import EventType, SignatureError, webhook

app = FastAPI()


@app.post("/passerelle/webhook", status_code=204)
async def passerelle_webhook(request: Request) -> None:
    try:
        event = webhook.parse(
            await request.body(),
            request.headers.get("Passerelle-Signature"),
            os.environ["PASSERELLE_WEBHOOK_SECRET"],
        )
    except SignatureError as error:
        raise HTTPException(400, str(error)) from error
    if event.type == EventType.PAYMENT_SUCCEEDED:
        mark_as_paid(event.data.reference)
```

- The same event can arrive more than once. Marking an order as paid twice is harmless; for anything else, such as sending a parcel, remember each `event.id` you handled.
- `PAYMENT_UNCONFIRMED` is not a failure: do not deliver, do not cancel, wait for the final event.
- Passerelle sends an event again when your server does not answer a 2xx within 10 seconds, for 72 hours. An event can still be missed, for example when your server stays down longer: when you have not heard about a transaction in time, read it with `get_payment`, `get_payout` or `get_refund`.
- To replace a secret, pass the old and the new one in a list until the change is done.

## What you get back

Read-only dataclasses: `Transaction` for payments, payouts and refunds, `Event`, `Transition`, `Checkout`. `payment.raw` is the JSON Passerelle sent, which is what the Android, iOS, Flutter and React Native sheets expect from your backend.

Passerelle can add an operator or a failure code without a new version of the API. A value this client does not know stays a string instead of an enum, so `payment.status == Status.SUCCEEDED` is always safe. Fields it does not know are in `payment.raw`.

Every call is in [`_operations.py`](https://github.com/nativia-co/passerelle/blob/main/sdk/python/src/nativia_passerelle/_operations.py), with the same names as in [spec/openapi.yaml](https://github.com/nativia-co/passerelle/blob/main/spec/openapi.yaml), in snake case.

## Test your integration

Run the simulator, which plays every operator. The last four digits of the number choose what happens: `0000` pays, `0001` lacks funds, `0005` sends the webhook twice.

```bash
npx @nativia/passerelle dev --forward-to http://localhost:8000/passerelle/webhook
```

`webhook.sign(body, secret)` writes a valid signature for your own tests. `Passerelle(..., transport=...)` replaces the network with a function of yours.

## Develop

`models.py` and `_operations.py` come from `spec/openapi.yaml`: change it, then run `node tools/codegen/generate.mjs` from the repository root.

```bash
pip install -e .
python -m unittest discover -s tests                                         # without a server
PASSERELLE_URL=http://localhost:8787 python -m unittest discover -s tests    # with `passerelle dev --delay 200` running
```
