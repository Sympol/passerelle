# Passerelle for Java

*Lire ce guide en français : [README.fr.md](README.fr.md).*

The Java client for [Passerelle](https://github.com/nativia-co/passerelle), the open source API for
mobile money in Africa: ask a customer to pay, send money, refund, and read signed webhooks.

- **Java 11 or newer** (`--release 11`), on the JVM.
- **No runtime dependency**: the JDK's own HTTP client, JSON codec, cryptography and logging. The
  client cannot clash with the dependencies of the project that pulls it in.
- Typed requests, typed responses, typed errors, configurable retries and structured logs that
  never carry the secret key or a request body.
- Immutable value objects, interfaces for the transport and the logger, and Javadoc on every
  public API.

> **Status: preview (0.2.0).** The API can still change before 1.0. It is not on Maven Central
> yet: install it from this repository for now (see below).

## Install

Build and install the client in your local Maven repository:

```bash
git clone https://github.com/nativia-co/passerelle.git
cd passerelle/sdk/java
mvn install
```

Then depend on it.

With Maven:

```xml
<dependency>
  <groupId>co.nativia</groupId>
  <artifactId>passerelle</artifactId>
  <version>0.2.0</version>
</dependency>
```

With Gradle:

```kotlin
implementation("co.nativia:passerelle:0.2.0")
```

Nothing else is needed at runtime: the jar has no dependency. `junit-jupiter` is the only test
dependency. The jar is compiled with `--release 11`, so it runs on Java 11, 17, 21 and newer.

## Ask a customer to pay

```java
import co.nativia.passerelle.Passerelle;
import co.nativia.passerelle.error.ApiException;
import co.nativia.passerelle.error.NetworkException;
import co.nativia.passerelle.error.PasserelleException;
import co.nativia.passerelle.model.Status;
import co.nativia.passerelle.model.Transaction;
import co.nativia.passerelle.request.TransactionRequest;

Passerelle passerelle = new Passerelle("https://pay.myshop.cm", System.getenv("PASSERELLE_API_KEY"));

TransactionRequest order = TransactionRequest.builder(15000, "XAF", "+237670000000")
        .reference("CMD-1042")
        .description("Order 1042")
        .metadata(java.util.Map.of("cart", "7"))
        .idempotencyKey("CMD-1042-1")
        .build();

try {
    Transaction payment = passerelle.createPayment(order);

    if (payment.status().is(Status.PENDING)) {
        // The customer confirms on their phone. The final status comes by webhook.
        payment.nextAction().ifPresent(action -> sendCustomerTo(action.url()));
    }
} catch (ApiException refused) {
    // Passerelle, or something in front of it, refused the call. Nothing was created.
    System.err.println(refused.status() + " " + refused.typeId() + ": " + refused.getMessage());
} catch (NetworkException cut) {
    // No answer. The payment may exist: send the same request with the same key again.
    Transaction payment = passerelle.createPayment(order.withIdempotencyKey(cut.idempotencyKey()));
} catch (PasserelleException other) {
    // Any other failure the client reports: see "When a call fails".
    throw other;
}
```

Amounts are integers in the currency's minor unit: `15000` is 15 000 FCFA, `50000` is 500.00 KES.
`createPayment(15000, "XAF", "+237670000000")` is a shortcut when you have nothing optional to
send. `createPayout(...)` has the same shape.

`createPayment` usually answers `pending`. Then:

- `pending`: the customer has not confirmed yet.
- `unconfirmed`: the operator has not said whether money moved. **Do not deliver and do not
  cancel**: wait for the final webhook or call `getPayment(id)` later.
- `succeeded`, `failed`, `expired`: final. `payment.failureCode()` says why, when it failed.

A transaction that needs a page or an app carries a `nextAction()`: send the customer to its URL,
then wait for the webhook. A page the customer closed means nothing.

## Configure the client

Everything is on `PasserelleConfig`, which is immutable: build it once, share it.

```java
import co.nativia.passerelle.config.PasserelleConfig;
import co.nativia.passerelle.config.RetryPolicy;
import co.nativia.passerelle.logging.StructuredLogger;
import java.time.Duration;

PasserelleConfig config = PasserelleConfig.builder("https://pay.myshop.cm", apiKey)
        .connectTimeout(Duration.ofSeconds(3))     // opening a connection, default 5 s
        .requestTimeout(Duration.ofSeconds(20))    // the whole call, default 30 s
        .retryPolicy(RetryPolicy.standard())       // default: no retry
        .logger(new StructuredLogger("passerelle")) // default: silent
        .header("X-Trace-Id", traceId)              // sent with every call
        .build();

Passerelle passerelle = new Passerelle(config);
```

| Setting | Default | What it does |
| --- | --- | --- |
| `connectTimeout` | 5 s | How long opening a connection may take |
| `requestTimeout` | 30 s | How long the whole call may take, response included |
| `retryPolicy` | `RetryPolicy.none()` | Whether and how a failed call is tried again |
| `logger` | `NoopLogger.INSTANCE` | Where structured events are written |
| `header(name, value)` | none | A header to add to every call |

The headers `Authorization`, `Content-Type`, `Accept`, `User-Agent`, `Idempotency-Key` and the
ones the JDK HTTP client manages (`Host`, `Connection`, `Content-Length`, `Expect`, `Upgrade`)
cannot be replaced by `header(...)`: they belong to the client.

`new Passerelle(url, apiKey)` uses the defaults above. The two-argument constructor
`new Passerelle(config, transport)` takes your own `Transport` (your HTTP stack, or a fake in a
test) instead of the JDK's `JdkHttpTransport`. A tuned `java.net.http.HttpClient` (TLS settings,
proxy, executor) goes in through `new JdkHttpTransport(httpClient)`; keep
`Redirect.NEVER` on it, as the transport's own constructors do.

One client is safe to share between threads and reuses its connection pool. Create it once at
startup; do not create one per request.

### Timeouts in practice

`requestTimeout` is per attempt. A mobile money payment waits for the operator and may take
several seconds: keep a generous request timeout for `createPayment` / `createPayout` and a short
connect timeout. A timeout is a `NetworkException`, not an `ApiException`: the payment may have
been created, so retry with the same idempotency key.

## Every call

Each method returns a typed object or a `List` of them and throws `PasserelleException` on failure
(more on that below).

| Resource | Methods |
| --- | --- |
| Payments | `createPayment(...)`, `listPayments()`, `listPayments(limit)`, `getPayment(id)`, `refreshPayment(id)`, `listPaymentTransitions(id)`, `listPaymentRefunds(id)` |
| Payouts | `createPayout(...)`, `listPayouts()`, `listPayouts(limit)`, `getPayout(id)`, `refreshPayout(id)`, `listPayoutTransitions(id)` |
| Refunds | `createRefund(paymentId)`, `createRefund(paymentId, RefundRequest)`, `listRefunds()`, `listRefunds(limit)`, `getRefund(id)`, `refreshRefund(id)`, `listRefundTransitions(id)` |
| Operators | `listOperators()` |
| Customer page | `getCheckout(id)` — public, no secret key sent |
| Simulator (dev only) | `listScenarios()`, `approveSimulated(id)`, `declineSimulated(id)` |
| Health | `health()` — public, no secret key sent |

`limit` is from 1 to 100; the default is 20. Ids are percent-encoded before they go in a path, so
an id containing `/` or `?` cannot change the route. `refreshX(id)` asks the operator for the
latest status now.

The ticket is always the same, whichever call you make:

```java
Transaction payment = passerelle.getPayment(paymentId);
List<Transition> history = passerelle.listPaymentTransitions(paymentId);
Transaction refund = passerelle.createRefund(paymentId, RefundRequest.builder()
        .amount(5000)                 // omit to refund what is left
        .reason("Article returned")
        .metadata(java.util.Map.of("ticket", "12"))
        .idempotencyKey("REFUND-1042-1")
        .build());
```

`RefundRequest.builder().build()` sends `{}`: refund everything that is left. A refund is a
`Transaction` whose `kind()` is `refund`; `paymentId()` points to the payment it belongs to, and
the payment's `amountRefunded()` grows as refunds succeed. The simulator supports refunds today;
real connectors add them one by one.

### The request objects

`TransactionRequest` and `RefundRequest` are immutable and validate what they will send before
anything reaches the network:

- `amount` at least 1, `currency` three capital letters (ISO 4217), `phone` not blank;
- `reference`, `description` and `reason` not blank when set, `metadata` keys not blank and values
  not `null`;
- the idempotency key 1 to 255 printable ASCII characters.

They are value objects (`equals`, `hashCode`, `toString`), `toBuilder()` copies one to change a
field, and `withIdempotencyKey(key)` rebuilds one for a retry.

## What you get back

All model objects are immutable, their `List` and `Map` properties are read-only, and every one has
`raw()`: the JSON object Passerelle sent. Keep it to pass on to your app, or to read a field newer
than this version of the client.

| Type | What it is |
| --- | --- |
| `Transaction` | A payment, a payout or a refund. `amount()`, `currency()`, `operator()`, `phone()`, `status()`, `failureCode()`, `failureMessage()`, `reference()`, `description()`, `metadata()`, `amountRefunded()`, `nextAction()`, `livemode()`, dates |
| `Transition` | One line of a transaction's history: `from()`, `to()`, `source()`, `failureCode()`, `createdAt()` |
| `Checkout` | The public view a customer page may show: no metadata, no operator reference, masked phone |
| `ConfiguredOperator` | An operator this server reaches: `currencies()`, `payouts()`, `refunds()`, `livemode()` |
| `Scenario` | A simulator scenario: `suffix()`, `name()`, `description()` |
| `Event` | A webhook: `id()`, `type()`, `createdAt()`, `data()` (a `Transaction`) |

Optional properties return `Optional`: `payment.failureCode()`, `payment.reference()`,
`payment.nextAction()`, `transition.from()`, … Amounts are `long`, in the currency's minor unit.

### A value this version does not know

Passerelle can add an operator, a status, a failure code or an event type without a new version of
the client. Those are `EnumValue<T>` rather than plain enums:

```java
if (payment.status().is(Status.SUCCEEDED)) {
    deliver(payment);
} else if (payment.status().known().isEmpty()) {
    // A status newer than this client: log status().id() and read payment.raw().
    log.warn("unknown status {}", payment.status().id());
}

String operatorId = payment.operator().id();       // "mtn_momo", or "new_money"
Status known = payment.status().known().orElse(null); // null when unknown
```

`EnumValue.known()` is empty for a value the client does not know, while `id()` still carries
exactly what the server sent. Fields the client does not know at all stay in `raw()`.

## Idempotency

Every call that creates something (payment, payout, refund) carries an `Idempotency-Key`. The same
key with the same arguments returns the first transaction (`200`, with an `Idempotent-Replayed`
header) instead of creating a second one. The same key with other arguments returns
`409 idempotency_conflict`.

- Give a key yourself when the call is part of a business action: `CMD-1042-1`, then `CMD-1042-2`
  for a new attempt.
- When you give none, the client makes a random key **for that call**. A failure then carries the
  key it used (`error.idempotencyKey()`). Send again with that key, not with a fresh one:

```java
TransactionRequest request = TransactionRequest.builder(15000, "XAF", phone)
        .reference(orderId)
        .idempotencyKey(orderId + "-1")
        .build();

try {
    return passerelle.createPayment(request);
} catch (NetworkException cut) {
    // Same request, same key: safe, even if the first call did create the payment.
    return passerelle.createPayment(request.withIdempotencyKey(cut.idempotencyKey()));
}
```

- A failed payment keeps its key too. When the customer tries again after a refusal, or with
  another number, use a new key (`CMD-1042-2`).
- On `409`, do not change the body under the same key. Wait, then read the resource or call again
  with the same body and key; the first call may still be running.

### Retries

The client does **not** retry by default. Opt in once:

```java
PasserelleConfig config = PasserelleConfig.builder(url, apiKey)
        .retryPolicy(RetryPolicy.standard())
        .build();
```

`RetryPolicy.standard()` makes at most 3 attempts; waits 200 ms, 400 ms between them
(exponential, capped at 5 s, with ±25 % jitter); tries again on a lost connection, on `5xx` and on
`429`. It resends the exact same request, idempotency key included: a payment cannot be created
twice by a retry.

Build your own policy:

```java
RetryPolicy policy = RetryPolicy.builder()
        .maxAttempts(4)
        .initialBackoff(Duration.ofMillis(300))
        .multiplier(2.0)
        .maxBackoff(Duration.ofSeconds(10))
        .jitter(0.25)
        .retryOnNetwork(true)
        .retryOnStatus(status -> status == 429 || status >= 500)
        .build();
```

Whether a refusal is worth retrying is on the error:
`ApiException.retryable()` (true for `operator_error`, 5xx and 429; false for validation,
authentication, not found and conflict). A `NetworkException` may be retried with the same key.

## When a call fails

```java
import co.nativia.passerelle.error.ErrorCategory;

try {
    Transaction payment = passerelle.createPayment(request);
} catch (ApiException refused) {
    ErrorCategory category = refused.category();
    if (category.retryable()) {
        // OPERATOR (502 operator_error): nothing was created; try later or another operator.
        // SERVER (5xx, 429): Passerelle or a proxy failed; retry with the same request and key.
    } else if (category == ErrorCategory.VALIDATION) {
        // 400, 422, invalid_request: refused.param() names the argument to fix.
    } else if (category == ErrorCategory.CONFLICT) {
        // 409 idempotency_conflict: wait, then read the resource or resend the same body and key.
    } else if (category == ErrorCategory.AUTHENTICATION) {
        // 401, 403, authentication_error: fix the key. Do not retry.
    } else {
        // NOT_FOUND, CLIENT, UNKNOWN: read status(), typeId(), param() and body().
    }
} catch (NetworkException cut) {
    // No answer: refused, cut or too slow. The call may exist. Same request, same key.
    // cut.category() is ErrorCategory.NETWORK, and cut.retryable() is true.
}
```

`PasserelleException` is the checked parent of the two you will catch; it has
`idempotencyKey()`. Both children also answer `category()` and `retryable()`: a network failure is
in `ErrorCategory.NETWORK` and is retryable. Other things can be thrown:

| Exception | When | What to do |
| --- | --- | --- |
| `IllegalArgumentException` | An argument the client can check itself is unusable: blank id, `limit` out of 1..100, bad amount, currency, phone, header, timeout, URL or key | Fix the call; nothing was sent |
| `ApiException` | Passerelle, or something in front of it, answered with a non-2xx status, or with a 2xx body that is not a JSON object | Read `status()`, `type()`, `param()`, `category()`, `retryable()` |
| `NetworkException` | No answer: connection refused, cut, timeout, interrupted thread | Retry the same request with the same key |
| `JsonException` (unchecked) | A 2xx JSON object did not have the fields the model needs, or a text is not JSON | The server broke its contract: log `raw` and look at the response. Not retryable |
| `SignatureException` | A webhook signature is missing, wrong or too old | Answer 400 and ignore the body |
| `PasserelleException` | The checked parent; catch it last | |

On an `ApiException`:

| Accessor | Meaning |
| --- | --- |
| `status()` | The HTTP status |
| `type()` / `typeId()` | The `ErrorType` when known (`Optional`), and the raw text either way |
| `param()` | The argument at fault, when the API names one |
| `category()` | The group below |
| `retryable()` | Whether trying the same call again can help |
| `body()` | The parsed `error` object, read-only |
| `idempotencyKey()` | The key the call was sent with, or `null` for a call that creates nothing |

| Category | Typically | `retryable()` |
| --- | --- | --- |
| `AUTHENTICATION` | 401, 403, `authentication_error` | no — fix the key |
| `VALIDATION` | 400, 422, `invalid_request`, `operator_not_supported` | no — fix the argument (`param()`) |
| `NOT_FOUND` | 404, `not_found` | no |
| `CONFLICT` | 409, `idempotency_conflict` | no — wait, then read or retry the same call |
| `OPERATOR` | 502, `operator_error` | yes — the operator failed; nothing was created |
| `SERVER` | 5xx, 429 | yes — Passerelle or a proxy failed; retry with the same key |
| `CLIENT` | Another 4xx | no |
| `UNKNOWN` | A 2xx that was not a JSON object, or a status the client cannot place | no |
| `NETWORK` | `NetworkException`: the server did not answer | yes — same request, same key |

A refusal that did not come from Passerelle (a proxy's HTML 502, for instance) has an empty
`type()` and keeps the HTTP status and body: `category()` still says `SERVER`, and the message is
`POST https://…/v1/payments: HTTP 502, not an answer from Passerelle`.

## Webhooks

A webhook carries `Passerelle-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "t.body">`.
`Webhook.parse` checks that signature, refuses a webhook older (or further in the future) than
five minutes, then reads the `Event`. Verify the **raw bytes** before any JSON library reads them:
a body decoded and encoded again is not the body the server signed.

With the JDK's own HTTP server (nothing to add):

```java
import co.nativia.passerelle.Webhook;
import co.nativia.passerelle.error.SignatureException;
import co.nativia.passerelle.model.Event;
import co.nativia.passerelle.model.EventType;
import com.sun.net.httpserver.HttpServer;

HttpServer server = HttpServer.create(new InetSocketAddress(8080), 0);
server.createContext("/passerelle/webhook", exchange -> {
    try {
        byte[] rawBody = exchange.getRequestBody().readAllBytes();
        String signature = exchange.getRequestHeaders().getFirst(Webhook.SIGNATURE_HEADER);
        Event event = Webhook.parse(rawBody, signature, System.getenv("PASSERELLE_WEBHOOK_SECRET"));

        if (event.type().is(EventType.PAYMENT_SUCCEEDED)) {
            markAsPaid(event.data().reference().orElseThrow(), event.id());
        }
        exchange.sendResponseHeaders(204, -1);       // any 2xx acknowledges: record first, then answer
    } catch (SignatureException refused) {
        exchange.sendResponseHeaders(400, -1);        // not from your server, or too old
    } finally {
        exchange.close();
    }
});
server.start();
```

- **The same event can arrive more than once**: handle each `event.id()` once (store the ids you
  processed; payouts and deliveries are not idempotent on their own). Passerelle sends an event
  again after any answer that is not 2xx.
- `payment.unconfirmed` / `payout.unconfirmed` / `refund.unconfirmed` are not failures: do not
  deliver, do not cancel. The final event follows. `event.type().isFinal()` tells them apart.
- **Rotate a secret** without a gap: pass the old and the new secret,
  `Webhook.parse(body, signature, oldSecret, newSecret)`, until the old one is gone.
- `Webhook.parse(body, signature, Duration.ofSeconds(60), secret)` changes the accepted age.
  Keep the server's clock in sync (NTP): the window is checked against `Instant.now()`.
- `Webhook.sign(body, secret)` writes a valid header for your own tests, and
  `Webhook.sign(body, secret, Instant)` at a chosen time. The secret is your webhook secret, not
  the API key: the client never needs the API key to read a webhook.
- A signed body that is not a JSON event throws `JsonException` (unchecked): the signature
  matched, the payload did not.

## Logging

By default the client is silent. `new StructuredLogger("passerelle")` writes one line per event
with `java.util.logging`, at the level of the event, with its fields:

```text
passerelle response method=POST path=/v1/payments status=201 duration_ms=142 response_bytes=389 replayed=false idempotency_key=CMD-1042-1
passerelle api error method=POST path=/v1/payments status=400 error_type=invalid_request error_category=VALIDATION param=amount duration_ms=21 ...
```

| Level | Event | Fields |
| --- | --- | --- |
| `DEBUG` | `request` | method, path, authenticated, idempotency key, **redacted** headers, body size, timeout |
| `INFO` | `response` | method, path, status, duration, response size, replayed, idempotency key |
| `WARN` | `api_error` | method, path, status, error type, category, param, duration, response size, idempotency key, the exception |
| `WARN` | `network_error` | method, path, duration, idempotency key, the exception |
| `ERROR` | `invalid_response` | method, path, the JSON failure |

What is **never** logged: the API key, `Authorization` (and other credential headers: they are
replaced by `***` if headers are shown at all), request or response bodies, phone numbers,
metadata, query strings. `headers` in the debug event goes through `Redactor`, so a proxy's
`Cookie` or `X-Api-Key` is hidden too. The error's message is whatever Passerelle answered, not
the secret.

Set the quietest level worth writing: `new StructuredLogger("passerelle", LogLevel.INFO)` is the
default; `LogLevel.DEBUG` also writes requests. The logger is gated with `isEnabled(level)`, so a
disabled level costs no string work. To send events to SLF4J, Log4j or your collector, implement
the one-method interface:

```java
PasserelleLogger logger = event -> collector.write(event.level(), event.message(), event.fields());
PasserelleConfig config = PasserelleConfig.builder(url, key).logger(logger).build();
```

With `java.util.logging`, raise the level in `logging.properties`:

```properties
passerelle.level=FINE
java.util.logging.ConsoleHandler.level=ALL
```

## Test your integration

```bash
cd sdk/java
mvn test      # unit tests: no network, a fake Transport
mvn verify    # unit tests, the real-HTTP integration tests, coverage check, javadoc
```

`mvn verify` starts a local HTTP server inside the JVM for the integration tests: real JDK
transport, real sockets, real JSON. The build fails under **80 % line coverage** (JaCoCo); the
current suite is at about 99 % lines and 98 % branches. The report is in
`target/site/jacoco/index.html`.

Against the real Passerelle simulator, start it in one shell:

```bash
npx @nativia/passerelle dev --delay 200
# or, in this repository: node packages/passerelle/dist/cli.js dev --delay 200
```

then, in another:

```bash
cd sdk/java
PASSERELLE_URL=http://127.0.0.1:8787 mvn verify
```

The simulator tests are skipped unless `PASSERELLE_URL` is set. They pay, wait for the final
status, refund in part then in full, send a payout, open a page-based payment, approve and decline
simulated transactions, and read every error the API can send. `PASSERELLE_API_KEY` defaults to
the simulator's development key, `sk_test_passerelle`.

The simulator picks the outcome from the last four digits of the number: `0000` pays, `0001`
lacks funds, `0005` loses the first answer, `0009` asks for a page, `0011` makes the operator
unreachable. `listScenarios()` returns the current list.

In your own tests:

- `new Passerelle(config, transport)` replaces the network with a lambda
  `request -> new HttpResponse(status, headers, body)`; `HttpRequest` gives you the method, URI,
  headers, body and timeout that would have been sent.
- `Webhook.sign(body, secret)` makes a webhook your receiver accepts.
- `approveSimulated` / `declineSimulated` play the customer against the simulator.

## Production checklist

**Keep the secret on the server.** This client is for a backend. The API key must never reach a
browser, an app, a log or a customer page. Read it from the environment or a secret manager; use a
separate key for each environment and rotate one without downtime. For a customer page, call
`getCheckout(id)` from your backend: it sends no key and returns only what a customer may see.
Talk to Passerelle over HTTPS; the JDK's default trust store applies, and a custom `HttpClient`
handles a private CA. Redirects are never followed, so a 3xx cannot send the key elsewhere.

**Share one client.** `Passerelle` is immutable and thread-safe; one instance per server
process(es) keeps one connection pool. `close()` does not exist on `HttpClient` in Java 11: drop
the client reference at shutdown, let in-flight calls finish, and if you supplied your own
`HttpClient` with an executor, shut that executor down yourself. The client is synchronous:
call it from a worker thread, never from an event-loop/reactor thread.

**Choose both timeouts.** `connectTimeout` short (a few seconds); `requestTimeout` larger than the
slowest operator answer you accept (the default 30 s is a reasonable start for payments). A
timeout is a `NetworkException`, not a refusal: retry with the same key.

**Opt into retries in production.** `RetryPolicy.standard()` (3 attempts, exponential backoff,
jitter, network/5xx/429 only) is safe because the same request and key are resent. Do not retry
on `retryable() == false`; fix the call instead. Do not retry a `409`: wait and read the resource
or resend the same body and key. A retry loop of your own should be bounded and honour 429.

**Make idempotency yours.** The key belongs to the business action, not to the HTTP call. Pick it
before the first call, store it with the order before sending, and reuse it after any timeout or
5xx. A new attempt after a failure or with another number needs a new key. Never regenerate a key
because the previous attempt was lost.

**Treat webhooks as at-least-once.** Verify the raw body, record the event durably, deduplicate on
`event.id()`, then answer 2xx quickly. Do not put slow work before the 2xx. Tolerate an
`unconfirmed` event arriving before the final one and a final event arriving late; do not deliver
or cancel on `unconfirmed`. Rotate the secret with both values, keep the accepted age at five
minutes (or less) and keep the host clock on NTP.

**Log with a level you can afford.** `INFO`: one line per call with status and duration.
`DEBUG` adds request headers (redacted), only when you are debugging: it is still one line per
call, but more data. Never attach request or response bodies to your logger yourself: they carry
phone numbers and metadata. Use the extra header for a trace id. Route `java.util.logging` to
stdout in containers and ship it.

**Memory and throughput.** One JDK `HttpClient` keeps its connections alive and multiplexes
HTTP/2 where the server offers it. Responses are buffered in memory: fine for the small JSON
answers of the API, not for streaming a file (the API has none). Do not keep `raw()` maps around
when you are done with the typed object, and do not create a client per request. The client
itself holds no growing state.

**Deploy.** The jar is plain Java 11, no native library and no runtime dependency: any JVM
container works. A health check is `passerelle.health()` (public, no key). A new server version
can add fields and enum values without breaking this client: unknown values stay as text and
live in `raw()`. Upgrade to get the new methods; the changelog is in [CHANGELOG.md](CHANGELOG.md).

## Compatibility and design

- Java 11+ — the jar is compiled with `--release 11`; CI runs it on 11, 17 and 21.
- Zero runtime dependencies: `java.net.http.HttpClient`, a small JSON codec of its own, the JDK's
  HMAC, and `java.util.logging`. Only JUnit 5 for tests.
- Immutable value objects: request builders, models, config, events. Mutable arrays handed in or
  out are copied; headers and collections are read-only.
- Interfaces at the edges: `Transport` (HTTP), `PasserelleLogger` (events), `Sleeper` (waiting);
  the client is a `final` class built from them.
- Validation close to the caller: `IllegalArgumentException` with the argument name, before any
  network call.
- Javadoc on every public type and method; doclint (all) checks it and fails the build on a
  warning, and `mvn verify` attaches a sources jar and a Javadoc jar.

## Develop

```bash
cd sdk/java
mvn verify                    # tests, integration tests, JaCoCo gate, jars, javadoc
mvn -Dtest=JsonTest test      # one unit test class
mvn javadoc:javadoc           # HTML Javadoc in target/reports/apidocs
```

Layout under `src/main/java/co/nativia/passerelle`:

| Package | Role |
| --- | --- |
| `co.nativia.passerelle` | `Passerelle` (the client), `Webhook` |
| `config` | `PasserelleConfig`, `RetryPolicy` |
| `http` | `Transport`, `JdkHttpTransport`, `HttpRequest`, `HttpResponse`, `HttpMethod` |
| `request` | `ApiRequest`, `RequestFactory`, `Retrier`, `IdempotencyKeys`, `TransactionRequest`, `RefundRequest` |
| `response` | `ResponseDecoder` (status check, JSON parsing, typed models) |
| `error` | `PasserelleException`, `ApiException`, `NetworkException`, `SignatureException`, `ErrorCategory`, `ErrorType` |
| `model` | `Transaction`, `Transition`, `Checkout`, `Event`, `ConfiguredOperator`, `Scenario`, `EnumValue` and the enums |
| `logging` | `PasserelleLogger`, `StructuredLogger`, `NoopLogger`, `LogEvent`, `LogLevel`, `Redactor` |
| `util` | `Json`, `Dates`, `Urls`, `Hex`, `Preconditions` |

The API contract is [spec/openapi.yaml](../../spec/openapi.yaml); the Python, JavaScript and PHP
clients generate their operations from it. This one is written by hand so it can expose builders,
`Optional`s, `EnumValue`s and Javadoc, and it runs with no dependencies at all.

## License

[Apache 2.0](LICENSE), like the rest of Passerelle.
