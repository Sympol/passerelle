# Passerelle 4 Java

The Java client for [Passerelle](https://github.com/nativia-co/passerelle), the open-source mobile money API for Africa: request a payment from a customer, send money, issue refunds, and read signed webhooks.

*Lire ce guide en français : [README.fr.md](README.fr.md).*

- **Java 11 or later** (`--release 11`), on the JVM.
- **No runtime dependencies**: the JDK's HTTP client, JSON codec, cryptography, and logging. The client cannot conflict with the dependencies of the project that adds it.
- Typed requests, responses, and errors, configurable retries, and structured logs that never contain the secret key or a request body.
- Immutable value objects, interfaces for transport and logging, and Javadoc across the entire public API.

> **Status: preview.** The API may still change before 1.0.

## Installation

The client is on Maven Central. With Maven:

```xml
<dependency>
  <groupId>co.nativia</groupId>
  <artifactId>passerelle</artifactId>
  <version>0.5.4</version>
</dependency>
```

With Gradle:

```kotlin
implementation("co.nativia:passerelle:0.5.4")
```

Nothing else is needed at runtime: the jar has no dependencies. `junit-jupiter` is the only test dependency. The jar is compiled with `--release 11`: it runs on Java 11, 17, 21, and later versions.

## Requesting a payment from a customer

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
        // The customer confirms on their phone. The final status arrives via webhook.
        payment.nextAction().ifPresent(action -> sendCustomerTo(action.url()));
    }
} catch (ApiException refused) {
    // Passerelle, or an intermediary in front of it, refused the call. Nothing was created.
    System.err.println(refused.status() + " " + refused.typeId() + ": " + refused.getMessage());
} catch (NetworkException cut) {
    // No response. The payment may exist: resend the same request with the same key.
    Transaction payment = passerelle.createPayment(order.withIdempotencyKey(cut.idempotencyKey()));
} catch (PasserelleException other) {
    // Any other failure reported by the client: see "When a call fails".
    throw other;
}
```

Amounts must be expressed as integers, in the smallest unit of the currency used. For example, `15000` represents **15,000 XOF** and `50000` represents **500.00 KES**.

If you do not need to provide any other parameters, you can directly use the `createPayment(15000, "XAF", "+237670000000")` methods to initiate a payment or `createPayout(...)` to make a transfer. **These methods are shortcuts that let you create a transaction without having to build a full request object.**

## Tracking a payment's status

The `createPayment` method generally returns a transaction whose initial status is `pending`.

Here are the possible statuses and what they mean:

`pending`: The payment is pending. The customer has not yet confirmed the transaction on their phone.

`unconfirmed`: The payment status could not yet be confirmed by the operator. It is not yet known whether the money was transferred or not. **Do not deliver the order and do not cancel the transaction. Wait for the webhook indicating the final status or query the transaction again with getPayment(id).**

`succeeded`: The payment was made successfully. This is a final status.

`failed`: The payment failed. This is a final status. The `failureCode()` field gives the cause of the failure, when available.

`expired`: The payment expired. This is also a final status.

## Customer redirect

Some transactions require the customer to go through a payment page or an app to confirm the operation.

In that case, the transaction contains a `nextAction` object that provides the URL to redirect the customer to.

*Once the customer has been redirected, wait for the webhook notification to learn the result of the transaction*.

Caution: **the fact that the customer closes the payment page does not mean the transaction failed or was canceled. Only the final status reported by Passerelle determines its outcome.**

## Configuring the client

Everything is configured on `PasserelleConfig`, which is immutable: build it once, share it.

```java
import co.nativia.passerelle.config.PasserelleConfig;
import co.nativia.passerelle.config.RetryPolicy;
import co.nativia.passerelle.logging.StructuredLogger;
import java.time.Duration;

PasserelleConfig config = PasserelleConfig.builder("https://pay.myshop.cm", apiKey)
        .connectTimeout(Duration.ofSeconds(3))     // opening a connection, default 5 s
        .requestTimeout(Duration.ofSeconds(20))    // the complete call, default 30 s
        .retryPolicy(RetryPolicy.standard())       // no retries by default
        .logger(new StructuredLogger("passerelle")) // silent by default
        .header("X-Trace-Id", traceId)              // sent with every call
        .build();

Passerelle passerelle = new Passerelle(config);
```

| Setting               | Default               | What it does                                        |
| --------------------- | --------------------- | --------------------------------------------------- |
| `connectTimeout`      | 5 s                   | Maximum time to open a connection                   |
| `requestTimeout`      | 30 s                  | Maximum time for the complete call, response included |
| `retryPolicy`         | `RetryPolicy.none()`  | Whether and how a failed call is retried            |
| `logger`              | `NoopLogger.INSTANCE` | Where structured events are written                 |
| `header(name, value)` | none                  | A header to add to every call                       |

<br />

The following HTTP headers cannot be modified using the `header(...)` method:

- Headers managed directly by the Passerelle client: `Authorization`, `Content-Type`, `Accept`, `User-Agent`, and `Idempotency-Key`.
- Headers reserved or automatically managed by the JDK HTTP client: `Host`, `Connection`, `Content-Length`, `Expect`, and `Upgrade`.

These headers are under the control of the HTTP client and therefore cannot be replaced with custom values.

The `new Passerelle(url, apiKey)` constructor initializes the client with the default settings described above.

If you want to customize the HTTP transport, you can use the `new Passerelle(config, transport)` constructor by providing your own implementation of `Transport`. This lets you use your own HTTP infrastructure or a simulated transport for your tests, in place of the standard `JdkHttpTransport` implementation.

You can also customize the JDK HTTP client (`java.net.http.HttpClient`) to configure certain settings, such as TLS certificates, the proxy, or the task executor (executor). To do this, pass your `HttpClient` instance to the `new JdkHttpTransport(httpClient)` constructor.

**Important:** make sure to keep the `Redirect.NEVER` setting in your `HttpClient` configuration, as is already the case in the default constructors. This prevents automatic following of HTTP redirects.

Finally, a single `Passerelle` instance can be used simultaneously by multiple threads. It is designed to be thread-safe and automatically reuses its HTTP connection pool.

It is therefore recommended to create a single instance at application startup and share it across your different processing tasks, rather than creating a new one for each request.

### Timeouts in practice

The `requestTimeout` parameter defines the maximum wait time for each request attempt, not for all attempts combined.

For a Mobile Money payment, processing can take several seconds, as it depends in particular on the operator's response time. It is therefore recommended to allow a sufficiently long timeout for the `createPayment` and `createPayout` methods, while keeping a relatively short `connectTimeout`.

**Caution:** if the timeout is exceeded, the client throws a `NetworkException`, not an `ApiException`.

This does not necessarily mean the operation failed: the payment or transfer may already have been created, even though the client did not receive a response.

In that case, if you want to retry the request, you must use **the same idempotency key** to avoid creating a duplicate transaction.

## Each call

Each method returns a typed object or a `List` of such objects, and throws `PasserelleException` on failure (details below); `health()` returns nothing.

| Resource                    | Methods                                                                                                                                                                        |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Payments                    | `createPayment(...)`, `listPayments()`, `listPayments(limit)`, `getPayment(id)`, `refreshPayment(id)`, `listPaymentTransitions(id)`, `listPaymentRefunds(id)`                   |
| Payouts                     | `createPayout(...)`, `listPayouts()`, `listPayouts(limit)`, `getPayout(id)`, `refreshPayout(id)`, `listPayoutTransitions(id)`                                                   |
| Refunds                     | `createRefund(paymentId)`, `createRefund(paymentId, RefundRequest)`, `listRefunds()`, `listRefunds(limit)`, `getRefund(id)`, `refreshRefund(id)`, `listRefundTransitions(id)`   |
| Operators                   | `listOperators()`                                                                                                                                                              |
| Customer page               | `getCheckout(id)` — public, no secret key sent                                                                                                                                  |
| Simulator (dev only)        | `listScenarios()`, `approveSimulated(id)`, `declineSimulated(id)`                                                                                                              |
| Health                      | `health()` — public, no secret key sent                                                                                                                                        |

The `limit` parameter sets the number of results to retrieve. Its value must be between 1 and 100. The default is 20.

Identifiers are automatically URL-encoded before being included in the request path. Thus, even if an identifier contains special characters such as `/` or `?`, they cannot alter the URL path or redirect the request to another route.

The `refreshPayment(id)`, `refreshPayout(id)` and `refreshRefund(id)` methods immediately request an updated status from the operator for the transaction in question.

### Example: retrieving a payment and issuing a refund

The process is the same regardless of the resource being handled. Here is an example showing how to retrieve a payment, view its history, and issue a refund:

```java
Transaction payment = passerelle.getPayment(paymentId);
List<Transition> history = passerelle.listPaymentTransitions(paymentId);
Transaction refund = passerelle.createRefund(paymentId, RefundRequest.builder()
        .amount(5000)                 // omit to refund whatever remains
        .reason("Article retourné")
        .metadata(java.util.Map.of("ticket", "12"))
        .idempotencyKey("REFUND-1042-1")
        .build());
```

If you use `RefundRequest.builder().build()`, the client sends an empty request (`{}`). In that case, Passerelle automatically refunds the full amount still available for refund.

A refund is also represented by a `Transaction` object.

You can in particular:

- Use `kind()` to identify the transaction type, whose value is `refund` for a refund.
- Use `paymentId()` to find the identifier of the payment the refund is associated with.
- Check `amountRefunded()` on the original payment to see the total amount already refunded. This value is updated as refunds succeed.

**Refund support:** the Passerelle simulator already supports refunds. For real operators, this feature is being rolled out gradually, connector by connector.

### Request objects

`TransactionRequest` and `RefundRequest` are immutable and validate what they are going to send before anything goes out over the network:

- `amount` at least 1, `currency` three uppercase letters (ISO 4217), `phone` non-empty;
- `reference`, `description`, and `reason` non-empty when provided, `metadata` keys non-empty and values non-null;
- the idempotency key: 1 to 255 printable ASCII characters.

They are value objects (`equals`, `hashCode`, `toString`), `toBuilder()` copies one to modify a field, and `withIdempotencyKey(key)` rebuilds one for a retry.

## What you receive

All model objects are immutable, their lists and maps are read-only, and each has `raw()`: the JSON object sent by Passerelle. Keep it to pass on to your application, or to read a field newer than this version of the client.

| Type                 | What it is                                                                                                                                                                                                                                               |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Transaction`        | A payment, a payout, or a refund. `amount()`, `currency()`, `operator()`, `phone()`, `status()`, `failureCode()`, `failureMessage()`, `reference()`, `description()`, `metadata()`, `amountRefunded()`, `nextAction()`, `livemode()`, dates              |
| `Transition`         | A line in a transaction's history: `from()`, `to()`, `source()`, `failureCode()`, `createdAt()`                                                                                                                                                          |
| `Checkout`           | The public view a customer page can show: without metadata or operator reference, phone masked                                                                                                                                                           |
| `ConfiguredOperator` | An operator that this server can reach: `currencies()`, `payouts()`, `refunds()`, `livemode()`                                                                                                                                                           |
| `Scenario`           | A simulator scenario: `suffix()`, `name()`, `description()`                                                                                                                                                                                              |
| `Event`              | A webhook: `id()`, `type()`, `createdAt()`, `data()` (a `Transaction`)                                                                                                                                                                                   |

Optional properties return an `Optional`: `payment.failureCode()`, `payment.reference()`, `payment.nextAction()`, `transition.from()`, … Amounts are `long`, in the currency's minor unit.

### A value this version does not know

Passerelle can add an operator, a status, a failure code, or an event type without a new version of the client. These are `EnumValue<T>` rather than plain enums:

```java
if (payment.status().is(Status.SUCCEEDED)) {
    deliver(payment);
} else if (payment.status().known().isEmpty()) {
    // A status newer than this client: log status().id() and read payment.raw().
    log.warn("unknown status {}", payment.status().id());
}

String operatorId = payment.operator().id();       // "mtn_momo", or "new_money"
Status known = payment.status().known().orElse(null); // null if unknown
```

`EnumValue.known()` is empty for a value the client does not know, while `id()` always carries exactly what the server sent. Fields the client does not know at all remain in `raw()`.

## Idempotency

Every call that creates something (payment, payout, refund) carries an `Idempotency-Key` header. The same key with the same arguments returns the first transaction (`200`, with an `Idempotent-Replayed` header) instead of creating a second one. The same key with different arguments returns `409 idempotency_conflict`.

- Provide a key yourself when the call is part of a business action: `CMD-1042-1`, then `CMD-1042-2` for a new attempt.
- When you do not provide one, the client generates a random key **for that call**. A failure then carries the key used (`error.idempotencyKey()`). Resend with that key, not a new one:

```java
TransactionRequest request = TransactionRequest.builder(15000, "XAF", phone)
        .reference(orderId)
        .idempotencyKey(orderId + "-1")
        .build();

try {
    return passerelle.createPayment(request);
} catch (NetworkException cut) {
    // Same request, same key: safe, even if the first call created the payment.
    return passerelle.createPayment(request.withIdempotencyKey(cut.idempotencyKey()));
}
```

- A failed payment keeps its key too. When the customer retries after a refusal, or with a different number, use a new key (`CMD-1042-2`).
- On a `409`, do not change the body under the same key. Wait, then re-read the resource or call again with the same body and the same key; the first call may still be running.

### Retries

The client **does not retry** by default. Enable it once and for all:

```java
PasserelleConfig config = PasserelleConfig.builder(url, apiKey)
        .retryPolicy(RetryPolicy.standard())
        .build();
```

`RetryPolicy.standard()` makes at most 3 attempts; waits 200 ms then 400 ms between them (exponential, capped at 5 s, with ±25% jitter); retries on lost connection, on `5xx`, and on `429`. It sends exactly the same request, idempotency key included: a retry cannot create two payments.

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

Whether a refusal is worth retrying can be read from the error: `ApiException.retryable()` (true for `operator_error`, 5xx, and 429; false for validation, authentication, not found, and conflict). A `NetworkException` can be retried with the same key.

## When a call fails

```java
import co.nativia.passerelle.error.ErrorCategory;

try {
    Transaction payment = passerelle.createPayment(request);
} catch (ApiException refused) {
    ErrorCategory category = refused.category();
    if (category.retryable()) {
        // OPERATOR (502 operator_error): nothing was created; retry later or elsewhere.
        // SERVER (5xx, 429): Passerelle or a proxy failed; retry, same request and same key.
    } else if (category == ErrorCategory.VALIDATION) {
        // 400, 422, invalid_request: refused.param() names the argument to fix.
    } else if (category == ErrorCategory.CONFLICT) {
        // 409 idempotency_conflict: wait, then re-read the resource or resend the same body.
    } else if (category == ErrorCategory.AUTHENTICATION) {
        // 401, 403, authentication_error: fix the key. Do not retry.
    } else {
        // NOT_FOUND, CLIENT, UNKNOWN: read status(), typeId(), param(), and body().
    }
} catch (NetworkException cut) {
    // No response: refusal, cut, or too slow. The call may exist. Same request, same key.
    // cut.category() is ErrorCategory.NETWORK, and cut.retryable() is true.
}
```

`PasserelleException` is the checked parent of the two exceptions to catch; it carries `idempotencyKey()`. Both children also respond to `category()` and `retryable()`: a network failure is in `ErrorCategory.NETWORK` and is retryable. Other exceptions may be thrown:

| Exception                      | When                                                                                                                                                                             | What to do                                                                                |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `IllegalArgumentException`     | An argument the client can check itself is unusable: empty identifier, `limit` outside 1..100, amount, currency, phone, header, timeout, URL, or invalid key                    | Fix the call; nothing was sent                                                            |
| `ApiException`                 | Passerelle, or an intermediary in front of it, responded with a non-2xx status, or with a 2xx body that is not a JSON object                                                     | Read `status()`, `type()`, `param()`, `category()`, `retryable()`                         |
| `NetworkException`             | No response: connection refused, cut, timeout exceeded, thread interrupted                                                                                                       | Retry the same request with the same key                                                  |
| `JsonException` (unchecked)    | A 2xx JSON object did not have the fields expected by the model, or a text is not JSON                                                                                          | The server broke its contract: log `raw` and look at the response. Not retryable          |
| `SignatureException`           | A webhook signature is missing, wrong, or too old                                                                                                                                 | Respond 400 and ignore the body                                                           |
| `PasserelleException`          | The checked parent; catch it last                                                                                                                                                |                                                                                           |

On an `ApiException`:

| Accessor              | Meaning                                                                     |
| --------------------- | --------------------------------------------------------------------------- |
| `status()`            | The HTTP status                                                             |
| `type()` / `typeId()` | The `ErrorType` when known (`Optional`), and the raw text in all cases      |
| `param()`             | The argument at fault, when the API names one                               |
| `category()`          | The group below                                                             |
| `retryable()`         | Whether retrying the same call can help                                     |
| `body()`              | The parsed `error` object, read-only                                        |
| `idempotencyKey()`    | The call's key, or `null` for a call that creates nothing                   |

| Category         | Generally                                                                            | `retryable()`                                          |
| ---------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| `AUTHENTICATION` | 401, 403, `authentication_error`                                                     | no — fix the key                                       |
| `VALIDATION`     | 400, 422, `invalid_request`, `operator_not_supported`                                | no — fix the argument (`param()`)                      |
| `NOT_FOUND`      | 404, `not_found`                                                                     | no                                                     |
| `CONFLICT`       | 409, `idempotency_conflict`                                                          | no — wait, then re-read or call again identically      |
| `OPERATOR`       | 502, `operator_error`                                                                | yes — the operator failed; nothing was created         |
| `SERVER`         | 5xx, 429                                                                             | yes — Passerelle or a proxy failed; same key           |
| `CLIENT`         | Another 4xx                                                                          | no                                                     |
| `UNKNOWN`        | A 2xx that was not a JSON object, or a status the client cannot classify             | no                                                     |
| `NETWORK`        | `NetworkException`: the server did not respond                                       | yes — same request, same key                           |

A refusal that does not come from Passerelle (a proxy's HTML 502 page, for example) has an empty `type()` and keeps the HTTP status and body: `category()` is still `SERVER`, and the message is `POST https://…/v1/payments: HTTP 502, not an answer from Passerelle`.

## Webhooks

A webhook carries `Passerelle-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "t.body">`. `Webhook.parse` verifies this signature, rejects a webhook older (or further in the future) than five minutes, then reads the `Event`.

Verify the **raw bytes** before a JSON library reads them: a decoded and re-encoded body is no longer the body signed by the server.

With the JDK HTTP server (nothing to add):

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
        exchange.sendResponseHeaders(204, -1);       // a 2xx acknowledges: record first, respond second
    } catch (SignatureException refused) {
        exchange.sendResponseHeaders(400, -1);        // not from your server, or too old
    } finally {
        exchange.close();
    }
});
server.start();
```

- **The same event can arrive multiple times**: process each `event.id()` only once (store processed identifiers; a payout or delivery is not idempotent in itself). Passerelle resends an event when your server does not answer a 2xx within 10 seconds, for a little over an hour (see [Handling webhooks](#handling-webhooks)).
- `payment.unconfirmed` / `payout.unconfirmed` / `refund.unconfirmed` are not failures: do not deliver, do not cancel. Wait for the final event. `event.type().isFinal()` distinguishes them.
- **Rotate a secret** without interruption: pass the old and new secret, `Webhook.parse(body, signature, oldSecret, newSecret)`, until the old one disappears.
- `Webhook.parse(body, signature, Duration.ofSeconds(60), secret)` changes the accepted age. Keep the server clock accurate (NTP): the window is compared to `Instant.now()`.
- `Webhook.sign(body, secret)` produces a valid header for your own tests, and `Webhook.sign(body, secret, Instant)` at a chosen instant. The secret is your webhook secret, not the API key: the client never needs the API key to read a webhook.
- A signed body that is not a JSON event throws `JsonException` (unchecked): the signature was good, the payload was not.

## Logging

By default, the client is silent. `new StructuredLogger("passerelle")` writes one line per event with `java.util.logging`, at the event's level, with its fields:

```text
passerelle response method=POST path=/v1/payments status=201 duration_ms=142 response_bytes=389 replayed=false idempotency_key=CMD-1042-1
passerelle api error method=POST path=/v1/payments status=400 error_type=invalid_request error_category=VALIDATION param=amount duration_ms=21 ...
```

| Level   | Event              | Fields                                                                                                                |
| ------- | ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `DEBUG` | `request`          | method, path, authenticated, idempotency key, **masked** headers, body size, timeout                                  |
| `INFO`  | `response`         | method, path, status, duration, response size, replayed, idempotency key                                              |
| `WARN`  | `api_error`        | method, path, status, error type, category, param, duration, response size, idempotency key, the exception            |
| `WARN`  | `network_error`    | method, path, duration, idempotency key, the exception                                                                |
| `ERROR` | `invalid_response` | method, path, the JSON failure                                                                                        |

What is **never** logged: the API key, `Authorization` (and other identifying headers: they are replaced with `***` if headers are shown), request or response bodies, phone numbers, metadata, query strings. The `headers` of the DEBUG event go through `Redactor`: a proxy's `Cookie` or `X-Api-Key` are masked too. The error message is what Passerelle responded, not the secret.

Set the most verbose level to write: `new StructuredLogger("passerelle", LogLevel.INFO)` is the default; `LogLevel.DEBUG` also writes requests. The log is filtered by `isEnabled(level)`: a disabled level costs no string construction. To send events to SLF4J, Log4j, or your collector, implement the single-method interface:

```java
PasserelleLogger logger = event -> collector.write(event.level(), event.message(), event.fields());
PasserelleConfig config = PasserelleConfig.builder(url, key).logger(logger).build();
```

With `java.util.logging`, raise the level in `logging.properties`:

```properties
passerelle.level=FINE
java.util.logging.ConsoleHandler.level=ALL
```

## Testing your integration

```bash
cd sdk/java
mvn test      # unit tests: no network, a simulated Transport
mvn verify    # unit tests, real HTTP integration tests, coverage, javadoc
```

The `mvn verify` command starts a local HTTP server directly in the JVM to run the integration tests. These tests use the real JDK HTTP transport, real network connections (sockets), and real JSON data processing.

The build and verification process fails if the test coverage rate is below **80%**, according to JaCoCo.

The current test suite achieves about **99% line coverage** and **98% branch coverage**.

The detailed coverage report is available here:

`target/site/jacoco/index.html`

Against the real Passerelle simulator, start it in a terminal:

```bash
npx @nativia/passerelle dev --delay 200
# or, in this repository: node packages/passerelle/dist/cli.js dev --delay 200
```

then, in another:

```bash
cd sdk/java
PASSERELLE_URL=http://127.0.0.1:8787 mvn verify
```

The simulator tests are skipped as long as `PASSERELLE_URL` is not set. They make payments, wait for the final status, refund partially then fully, send a payout, open a page payment, approve and decline simulated transactions, and read every error the API can send. `PASSERELLE_API_KEY` defaults to the simulator's development key, `sk_test_passerelle`.

The simulator chooses the outcome based on the last four digits of the number: `0000` pays, `0001` has insufficient funds, `0005` loses the first response, `0009` requests a page, `0011` makes the operator unreachable. `listScenarios()` returns the current list.

In your own tests:

- `new Passerelle(config, transport)` replaces the network with a lambda `request -> new HttpResponse(status, headers, body)`; `HttpRequest` gives the method, URI, headers, body, and timeout that would have been sent.
- `Webhook.sign(body, secret)` produces a webhook your receiver accepts.
- `approveSimulated` / `declineSimulated` play the customer against the simulator.

## Best practices before going to production

### Securing the API key

**Always keep your API key on the server side.** This SDK is intended to be used in a backend environment. Your API key must never be exposed in a browser, a mobile app, logs, or a page accessible to customers.

Store it in an environment variable or a secrets manager. Use a separate key for each environment (development, test, and production) and plan to be able to renew it without interrupting service.

If you need to display payment information on a customer-facing page, call `getCheckout(id)` from your backend. This method sends no API key and returns only the information customers are allowed to see.

All communications with Passerelle must use HTTPS. By default, the client relies on the JDK's trusted certificate store. If your infrastructure uses a private certificate authority, you can configure a custom `HttpClient` to support it.

Finally, HTTP redirects are never followed automatically. Thus, a 3xx response cannot redirect the request to another server and expose your API key.

### Managing the client instance

**Create a single `Passerelle` instance and share it across your different processing tasks.**

The `Passerelle` class is immutable and thread-safe (compatible with simultaneous use by multiple threads). A single instance per server process is enough: it automatically reuses the same HTTP connection pool.

In Java 11, `HttpClient` has no `close()` method. When shutting down your application, simply release the reference to your instance and let in-flight requests finish.

If you provided your own `HttpClient` with a task executor (`Executor`), you must also manage shutting down that executor yourself.

**Note:** the Passerelle client works synchronously. Use it from a worker thread and avoid calling it directly from an event loop or reactor thread, so as not to block the processing of other operations.

### Configuring timeouts

**Configure both timeouts carefully:**

- `connectTimeout`: prefer a short timeout, a few seconds, to establish the connection.
- `requestTimeout`: allow a long enough timeout to cover operator response times, especially the slowest ones. The default value of 30 seconds is a good starting point for payments.

If a timeout is exceeded, the client throws a `NetworkException`. This does not mean the operation failed: the payment or transfer may already have been created.

When retrying, be sure to reuse the same idempotency key.

### Enabling automatic retries

**It is recommended to enable a retry policy in production.**

`RetryPolicy.standard()` is a configuration suitable for most cases. It allows up to three attempts, with progressive backoff between them and slight random variation in delays (jitter).

Retries are limited to network errors, HTTP 5xx responses, and HTTP 429 (too many requests).

This policy is safe because each attempt sends exactly the same request, with the same idempotency key. It thus avoids creating multiple transactions for a single business operation.

A few rules to follow:

- If `retryable()` returns `false`, do not retry the request: fix the problem causing the error first.
- On an HTTP `409` response, do not retry immediately. Wait, then check the resource's state or resend exactly the same request with the same key.
- If you implement your own retry mechanism, limit the number of attempts and respect HTTP 429 responses.

### Managing idempotency keys

**The idempotency key must be associated with your business operation, not simply with an HTTP request.**

Generate this key before the first API call and record it with the command or operation concerned before sending the request.

Then reuse this same key in case of a timeout or an HTTP 5xx error.

However, if the payment failed and the customer wants to try again, particularly with a different phone number, generate a new idempotency key.

Never generate a new key simply because the response to the previous attempt was not received. The initial transaction may already have been created.

### Handling webhooks

**Treat webhooks as notifications that may be sent multiple times.**

The same event can arrive more than once: while your server does not answer 2xx, Passerelle sends it again, for a little over an hour. It can also be missed, for example when Passerelle restarts while retries are still waiting: they are kept in memory. When you have not heard about a transaction in time, read it with `getPayment(id)`, `getPayout(id)` or `getRefund(id)`.

To handle these notifications correctly, follow these steps:

1. Verify the webhook signature from the raw request body.
2. Durably record the event in your system.
3. Check its `event.id()` identifier to avoid processing the same event multiple times.
4. Quickly return an HTTP 2xx response to confirm receipt.

Avoid performing long processing before returning this response. Heavier operations can be delegated to asynchronous processing.

Your application must also account for transaction status specifics:

- An `unconfirmed` event may be received before the final event.
- The final event may arrive with some delay.
- An `unconfirmed` status means neither that the payment failed nor that it should be canceled. Do not deliver the order and do not cancel it based on this status alone.

When rotating your webhook secret, temporarily configure both secrets (old and new) to allow a transition without service interruption.

Keep a signature validity window of at most five minutes and make sure your server clock is synchronized with an NTP service.

### Configuring logs

**Choose a logging level suited to your environment.**

- `INFO`: logs one line per call, including the HTTP status and execution time. This is the recommended level for production.
- `DEBUG`: adds request headers, after masking sensitive information. Use this level only when you need to diagnose a problem.

Never pass request or response bodies to your logging system yourself. They may contain phone numbers and sensitive metadata.

To make operations easier to track, you can add a custom trace identifier to every request with an extra HTTP header.

In a container environment, configure `java.util.logging` to write to standard output (`stdout`), so your central log collector can pick the lines up.

### Memory and performance

The JDK's `HttpClient` reuses HTTP connections and multiplexes HTTP/2 where the server offers it.

API responses are fully loaded into memory before they are processed. That suits the small JSON answers Passerelle returns, but is not intended for large file transfers or streaming (the API offers no such content).

Do not keep `raw()` maps around once you no longer need the original JSON; use the typed SDK objects for your transactions.

Likewise, do not create a new client instance for every request: a shared instance reuses connections and keeps resource use down.

The client keeps no internal state that grows with the number of requests.

### Deployment

The SDK runs on Java 11 and later. It needs no native library and no external dependency at runtime, so it fits any JVM runtime.

To check that Passerelle is available, call `passerelle.health()`. The method is public and needs no API key.

The Passerelle server can also evolve without making your client incompatible: new fields or enum values can be added without forcing an immediate SDK upgrade. Unknown values are kept as text and remain available in `raw()`.

To use the new methods and features of later versions, update the SDK. The changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Compatibility and design

- Java 11+ — the jar is compiled with `--release 11`; CI runs it on 11, 17 and 21.
- Zero runtime dependency: `java.net.http.HttpClient`, a small hand-written JSON codec, the JDK's
  HMAC and `java.util.logging`. Only JUnit 5 for tests.
- Immutable value objects: request builders, models, configuration and events. Mutable arrays
  handed in or out are copied; headers and collections are read-only.
- Interfaces at the edges: `Transport` (HTTP), `PasserelleLogger` (events) and `Sleeper` (waiting);
  the client is a `final` class built from them.
- Validation close to the caller: `IllegalArgumentException` with the argument name, before any
  network call.
- Javadoc on every public type and method; doclint (`all`) checks it and fails the build on a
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

The API contract is defined in [spec/openapi.yaml](../../spec/openapi.yaml). The Python, JavaScript
and PHP SDKs are generated from that file for their operations.

Unlike those SDKs, the Java client is written by hand. That choice allows an API tailored to Java:
builders to construct requests, `Optional` objects for optional values, `EnumValue` for unknown
enum values, and complete Javadoc documentation.

This implementation also guarantees that the client works with no external dependency at runtime.

## License

[Apache 2.0](LICENSE), like the rest of Passerelle.
