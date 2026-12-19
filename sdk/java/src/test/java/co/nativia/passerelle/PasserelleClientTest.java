package co.nativia.passerelle;

import co.nativia.passerelle.config.PasserelleConfig;
import co.nativia.passerelle.config.RetryPolicy;
import co.nativia.passerelle.error.ApiException;
import co.nativia.passerelle.error.ErrorCategory;
import co.nativia.passerelle.error.ErrorType;
import co.nativia.passerelle.error.NetworkException;
import co.nativia.passerelle.http.HttpMethod;
import co.nativia.passerelle.http.HttpRequest;
import co.nativia.passerelle.http.HttpResponse;
import co.nativia.passerelle.http.Transport;
import co.nativia.passerelle.logging.LogEvent;
import co.nativia.passerelle.logging.LogLevel;
import co.nativia.passerelle.logging.PasserelleLogger;
import co.nativia.passerelle.model.Checkout;
import co.nativia.passerelle.model.ConfiguredOperator;
import co.nativia.passerelle.model.Operator;
import co.nativia.passerelle.model.Scenario;
import co.nativia.passerelle.model.Status;
import co.nativia.passerelle.model.Transaction;
import co.nativia.passerelle.model.Transition;
import co.nativia.passerelle.request.RefundRequest;
import co.nativia.passerelle.request.Sleeper;
import co.nativia.passerelle.request.TransactionRequest;
import co.nativia.passerelle.util.Json;
import co.nativia.passerelle.util.JsonException;
import org.junit.jupiter.api.Test;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PasserelleClientTest {

    private static final String SECRET = "sk_test_secret";
    private static final String PHONE = "+237670000000";

    private static PasserelleConfig config() {
        return PasserelleConfig.builder("https://pay.example/", SECRET).build();
    }

    private static PasserelleConfig config(PasserelleLogger logger) {
        return PasserelleConfig.builder("https://pay.example/", SECRET).logger(logger).build();
    }

    private static Map<String, Object> bodyOf(HttpRequest request) {
        return Json.parseObject(new String(request.body(), StandardCharsets.UTF_8));
    }

    private static HttpResponse withHeader(HttpResponse response, String name, String value) {
        Map<String, List<String>> headers = new LinkedHashMap<>(response.headers());
        headers.put(name, List.of(value));
        return new HttpResponse(response.status(), headers, response.body());
    }

    private static HttpResponse paymentsAnswer(int limit) {
        return Fixtures.json(200, Fixtures.list(Fixtures.payment(), Fixtures.payment()));
    }

    // ----------------------------------------------------------------------------- payments

    @Test
    void createsAPaymentWithTheBodyTheHeadersAndTheKeyTheCallerGave() throws Exception {
        RecordingTransport transport = new RecordingTransport().answer(Fixtures.paymentAnswer());
        Passerelle passerelle = new Passerelle(PasserelleConfig.builder("https://pay.example/", SECRET)
                .requestTimeout(Duration.ofSeconds(9))
                .header("X-Trace", "abc")
                .header("Authorization", "Bearer stolen")
                .build(), transport);

        Transaction payment = passerelle.createPayment(TransactionRequest.builder(15000, "XAF", PHONE)
                .operator(Operator.MTN_MOMO)
                .reference("CMD-1042")
                .description("Order 1042")
                .metadata(Map.of("cart", "7é"))
                .idempotencyKey("key-1")
                .build());

        assertEquals("pay_1", payment.id());
        assertEquals(Status.PENDING, payment.status().known().get());
        assertEquals(1, transport.requests.size());
        HttpRequest sent = transport.requests.get(0);
        assertEquals(HttpMethod.POST, sent.method());
        assertEquals("https://pay.example/v1/payments", sent.uri().toString());
        assertEquals("Bearer " + SECRET, sent.headers().get("Authorization"));
        assertEquals("abc", sent.headers().get("X-Trace"));
        assertEquals("key-1", sent.headers().get("Idempotency-Key"));
        assertEquals("application/json", sent.headers().get("Content-Type"));
        assertEquals("application/json", sent.headers().get("Accept"));
        assertEquals(Duration.ofSeconds(9), sent.timeout());
        assertEquals(Map.of(
                "amount", 15000L,
                "currency", "XAF",
                "phone", PHONE,
                "operator", "mtn_momo",
                "reference", "CMD-1042",
                "description", "Order 1042",
                "metadata", Map.of("cart", "7é")), bodyOf(sent));
    }

    @Test
    void theShortCreatePaymentSendsOnlyTheRequiredFieldsAndMakesItsOwnKey() throws Exception {
        RecordingTransport transport = new RecordingTransport().answer(Fixtures.paymentAnswer());

        Transaction payment = new Passerelle(config(), transport).createPayment(500, "XOF", PHONE);

        assertEquals("pay_1", payment.id());
        HttpRequest sent = transport.requests.get(0);
        assertEquals(Map.of("amount", 500L, "currency", "XOF", "phone", PHONE), bodyOf(sent));
        String key = sent.headers().get("Idempotency-Key");
        assertNotNull(key);
        assertTrue(key.matches("[0-9a-f]{32}"), key);
    }

    @Test
    void makesADifferentKeyForEachCreateWhenTheCallerHasNone() throws Exception {
        RecordingTransport transport = new RecordingTransport()
                .answer(Fixtures.paymentAnswer())
                .answer(Fixtures.paymentAnswer());
        Passerelle passerelle = new Passerelle(config(), transport);

        passerelle.createPayment(500, "XOF", PHONE);
        passerelle.createPayment(500, "XOF", PHONE);

        String first = transport.requests.get(0).headers().get("Idempotency-Key");
        String second = transport.requests.get(1).headers().get("Idempotency-Key");
        assertNotNull(first);
        assertNotNull(second);
        assertNotEquals(first, second);
    }

    @Test
    void aNetworkFailureKeepsTheKeyAndTheSameRequestCanBeSentAgainWithIt() throws Exception {
        RecordingTransport transport = new RecordingTransport()
                .fail(new NetworkException("connection cut", null))
                .answer(Fixtures.paymentAnswer());
        Passerelle passerelle = new Passerelle(config(), transport);
        TransactionRequest request = TransactionRequest.builder(500, "XAF", PHONE).build();

        NetworkException failure = assertThrows(NetworkException.class, () -> passerelle.createPayment(request));

        String key = transport.requests.get(0).headers().get("Idempotency-Key");
        assertNotNull(key);
        assertEquals(key, failure.idempotencyKey());
        assertEquals("connection cut", failure.getMessage());
        assertTrue(failure.getCause() instanceof NetworkException);

        Transaction payment = passerelle.createPayment(request.withIdempotencyKey(failure.idempotencyKey()));

        assertEquals("pay_1", payment.id());
        HttpRequest retried = transport.requests.get(1);
        assertEquals(key, retried.headers().get("Idempotency-Key"));
        assertEquals(bodyOf(transport.requests.get(0)), bodyOf(retried));
    }

    @Test
    void anApiRefusalCarriesItsStatusTypeParamAndKey() {
        RecordingTransport transport = new RecordingTransport()
                .answer(Fixtures.errorAnswer(400, "invalid_request", "amount must be positive", "amount"));
        Passerelle passerelle = new Passerelle(config(), transport);

        ApiException failure = assertThrows(ApiException.class, () -> passerelle.createPayment(
                TransactionRequest.builder(500, "XAF", PHONE).idempotencyKey("key-1").build()));

        assertEquals(400, failure.status());
        assertEquals(ErrorType.INVALID_REQUEST, failure.type().get());
        assertEquals("amount must be positive", failure.getMessage());
        assertEquals(Map.of("type", "invalid_request", "message", "amount must be positive", "param", "amount"),
                failure.body());
        assertEquals(ErrorCategory.VALIDATION, failure.category());
        assertFalse(failure.retryable());
        assertEquals("key-1", failure.idempotencyKey());
        assertEquals("key-1", transport.requests.get(0).headers().get("Idempotency-Key"));
    }

    @Test
    void getsRefreshesAndListsPayments() throws Exception {
        RecordingTransport transport = new RecordingTransport()
                .answer(Fixtures.json(200, Fixtures.payment()))
                .answer(Fixtures.paymentAnswer())
                .answer(Fixtures.json(200, Fixtures.list(Fixtures.transition())))
                .answer(paymentsAnswer(20))
                .answer(paymentsAnswer(100));
        Passerelle passerelle = new Passerelle(config(), transport);

        assertEquals("pay_1", passerelle.getPayment("pay_1").id());
        assertEquals("pay_1", passerelle.refreshPayment("pay_1").id());
        List<Transition> transitions = passerelle.listPaymentTransitions("pay_1");
        assertEquals(1, transitions.size());
        assertEquals("tr_1", transitions.get(0).id());
        List<Transaction> payments = passerelle.listPayments();
        assertEquals(2, payments.size());
        assertEquals(2, passerelle.listPayments(100).size());

        HttpRequest get = transport.requests.get(0);
        assertEquals(HttpMethod.GET, get.method());
        assertEquals("https://pay.example/v1/payments/pay_1", get.uri().toString());
        assertEquals("Bearer " + SECRET, get.headers().get("Authorization"));
        assertNull(get.body());

        HttpRequest refresh = transport.requests.get(1);
        assertEquals(HttpMethod.POST, refresh.method());
        assertEquals("https://pay.example/v1/payments/pay_1/refresh", refresh.uri().toString());
        assertNull(refresh.body());
        assertFalse(refresh.headers().containsKey("Content-Type"));
        assertFalse(refresh.headers().containsKey("Idempotency-Key"));

        assertEquals("https://pay.example/v1/payments/pay_1/transitions", transport.requests.get(2).uri().toString());
        assertEquals("https://pay.example/v1/payments?limit=20", transport.requests.get(3).uri().toString());
        assertEquals("https://pay.example/v1/payments?limit=100", transport.requests.get(4).uri().toString());
    }

    @Test
    void encodesAnIdSoItCannotChangeTheRoute() throws Exception {
        RecordingTransport transport = new RecordingTransport()
                .answer(Fixtures.json(200, Fixtures.payment()))
                .answer(Fixtures.json(200, Fixtures.payment()));
        Passerelle passerelle = new Passerelle(config(), transport);

        passerelle.getPayment("pay/1?");
        passerelle.getPayment("pay_1");

        URI escaped = transport.requests.get(0).uri();
        assertEquals("/v1/payments/pay%2F1%3F", escaped.getRawPath());
        assertNull(escaped.getRawQuery());
        assertEquals("https://pay.example/v1/payments/pay_1", transport.requests.get(1).uri().toString());
    }

    // ------------------------------------------------------------------------------ payouts

    @Test
    void sendsReadsRefreshesAndListsPayouts() throws Exception {
        RecordingTransport transport = new RecordingTransport()
                .answer(Fixtures.paymentAnswer())
                .answer(Fixtures.paymentAnswer())
                .answer(Fixtures.json(200, Fixtures.payment()))
                .answer(Fixtures.paymentAnswer())
                .answer(Fixtures.json(200, Fixtures.list(Fixtures.transition())))
                .answer(Fixtures.json(200, Fixtures.list(Fixtures.payment())))
                .answer(Fixtures.json(200, Fixtures.list(Fixtures.payment())));
        Passerelle passerelle = new Passerelle(config(), transport);

        Transaction payout = passerelle.createPayout(TransactionRequest.builder(2000, "XAF", PHONE)
                .reference("PAYOUT-1").idempotencyKey("payout-key-1").build());
        assertEquals("pay_1", payout.id());
        HttpRequest create = transport.requests.get(0);
        assertEquals(HttpMethod.POST, create.method());
        assertEquals("https://pay.example/v1/payouts", create.uri().toString());
        assertEquals("payout-key-1", create.headers().get("Idempotency-Key"));
        assertEquals(Map.of("amount", 2000L, "currency", "XAF", "phone", PHONE, "reference", "PAYOUT-1"), bodyOf(create));

        passerelle.createPayout(2000, "XAF", PHONE);
        String generated = transport.requests.get(1).headers().get("Idempotency-Key");
        assertNotNull(generated);
        assertTrue(generated.matches("[0-9a-f]{32}"));
        assertEquals(Map.of("amount", 2000L, "currency", "XAF", "phone", PHONE), bodyOf(transport.requests.get(1)));

        assertEquals("pay_1", passerelle.getPayout("pout_1").id());
        assertEquals("https://pay.example/v1/payouts/pout_1", transport.requests.get(2).uri().toString());

        assertEquals("pay_1", passerelle.refreshPayout("pout_1").id());
        HttpRequest refresh = transport.requests.get(3);
        assertEquals(HttpMethod.POST, refresh.method());
        assertEquals("https://pay.example/v1/payouts/pout_1/refresh", refresh.uri().toString());
        assertNull(refresh.body());

        assertEquals(1, passerelle.listPayoutTransitions("pout_1").size());
        assertEquals("https://pay.example/v1/payouts/pout_1/transitions", transport.requests.get(4).uri().toString());

        assertEquals(1, passerelle.listPayouts().size());
        assertEquals("https://pay.example/v1/payouts?limit=20", transport.requests.get(5).uri().toString());
        assertEquals(1, passerelle.listPayouts(5).size());
        assertEquals("https://pay.example/v1/payouts?limit=5", transport.requests.get(6).uri().toString());
    }

    // ------------------------------------------------------------------------------ refunds

    @Test
    void refundsAPaymentInFullOrInPartAndListsRefunds() throws Exception {
        RecordingTransport transport = new RecordingTransport()
                .answer(Fixtures.paymentAnswer())
                .answer(Fixtures.paymentAnswer())
                .answer(Fixtures.paymentAnswer())
                .answer(Fixtures.paymentAnswer())
                .answer(Fixtures.json(200, Fixtures.payment()))
                .answer(Fixtures.paymentAnswer())
                .answer(Fixtures.json(200, Fixtures.list(Fixtures.transition())))
                .answer(Fixtures.json(200, Fixtures.list(Fixtures.payment())))
                .answer(paymentsAnswer(20))
                .answer(paymentsAnswer(7));
        Passerelle passerelle = new Passerelle(config(), transport);

        passerelle.createRefund("pay_1");
        HttpRequest full = transport.requests.get(0);
        assertEquals("https://pay.example/v1/payments/pay_1/refunds", full.uri().toString());
        assertEquals("{}", new String(full.body(), StandardCharsets.UTF_8));
        assertEquals("application/json", full.headers().get("Content-Type"));
        String generated = full.headers().get("Idempotency-Key");
        assertNotNull(generated);
        assertTrue(generated.matches("[0-9a-f]{32}"));

        Transaction partial = passerelle.createRefund("pay_1", RefundRequest.builder()
                .amount(5000).reason("Article returned").metadata(Map.of("ticket", "12")).idempotencyKey("rk-1").build());
        assertEquals("pay_1", partial.id());
        HttpRequest part = transport.requests.get(1);
        assertEquals("rk-1", part.headers().get("Idempotency-Key"));
        assertEquals(Map.of("amount", 5000L, "reason", "Article returned", "metadata", Map.of("ticket", "12")), bodyOf(part));

        passerelle.createRefund("pay_1", RefundRequest.builder().idempotencyKey("rk-2").build());
        assertEquals("rk-2", transport.requests.get(2).headers().get("Idempotency-Key"));
        assertEquals("{}", new String(transport.requests.get(2).body(), StandardCharsets.UTF_8));

        passerelle.createRefund("pay_1", RefundRequest.builder().reason("Only the reason").idempotencyKey("rk-3").build());
        assertEquals(Map.of("reason", "Only the reason"), bodyOf(transport.requests.get(3)));

        assertEquals("pay_1", passerelle.getRefund("ref_1").id());
        assertEquals("https://pay.example/v1/refunds/ref_1", transport.requests.get(4).uri().toString());
        assertEquals("pay_1", passerelle.refreshRefund("ref_1").id());
        HttpRequest refresh = transport.requests.get(5);
        assertEquals("https://pay.example/v1/refunds/ref_1/refresh", refresh.uri().toString());
        assertEquals(HttpMethod.POST, refresh.method());
        assertNull(refresh.body());
        assertFalse(refresh.headers().containsKey("Idempotency-Key"));

        assertEquals(1, passerelle.listRefundTransitions("ref_1").size());
        assertEquals("https://pay.example/v1/refunds/ref_1/transitions", transport.requests.get(6).uri().toString());
        assertEquals(1, passerelle.listPaymentRefunds("pay_1").size());
        assertEquals("https://pay.example/v1/payments/pay_1/refunds", transport.requests.get(7).uri().toString());
        assertEquals(2, passerelle.listRefunds().size());
        assertEquals("https://pay.example/v1/refunds?limit=20", transport.requests.get(8).uri().toString());
        assertEquals(2, passerelle.listRefunds(7).size());
        assertEquals("https://pay.example/v1/refunds?limit=7", transport.requests.get(9).uri().toString());
    }

    // ---------------------------------------------------------------------------- operators

    @Test
    void listsTheOperatorsAndTheSimulatorScenarios() throws Exception {
        RecordingTransport transport = new RecordingTransport()
                .answer(Fixtures.json(200, Fixtures.list(Fixtures.operator(), Fixtures.operator())))
                .answer(Fixtures.json(200, Fixtures.list(Fixtures.scenario())));
        Passerelle passerelle = new Passerelle(config(), transport);

        List<ConfiguredOperator> operators = passerelle.listOperators();
        assertEquals(2, operators.size());
        assertEquals("mtn_momo", operators.get(0).operator().id());
        assertEquals("https://pay.example/v1/operators", transport.requests.get(0).uri().toString());

        List<Scenario> scenarios = passerelle.listScenarios();
        assertEquals(1, scenarios.size());
        assertEquals("0001", scenarios.get(0).suffix());
        assertEquals("https://pay.example/v1/simulator/scenarios", transport.requests.get(1).uri().toString());
        assertEquals("Bearer " + SECRET, transport.requests.get(1).headers().get("Authorization"));
    }

    // ------------------------------------------------------------------------------ checkout

    @Test
    void readsACheckoutWithoutEverSendingTheSecretKey() throws Exception {
        RecordingTransport transport = new RecordingTransport()
                .answer(Fixtures.json(200, Fixtures.checkout()))
                .answer(Fixtures.errorAnswer(404, "not_found", "No such payment", null));
        Passerelle passerelle = new Passerelle(config(), transport);

        Checkout checkout = passerelle.getCheckout("pay_1");

        assertEquals("pay_1", checkout.id());
        assertEquals("+237 6******00", checkout.phone());
        HttpRequest sent = transport.requests.get(0);
        assertEquals(HttpMethod.GET, sent.method());
        assertEquals("https://pay.example/v1/checkout/pay_1", sent.uri().toString());
        assertFalse(sent.headers().containsKey("Authorization"));
        assertEquals("application/json", sent.headers().get("Accept"));
        assertFalse(sent.headers().containsKey("Idempotency-Key"));

        ApiException missing = assertThrows(ApiException.class, () -> passerelle.getCheckout("pay_2"));
        assertEquals(404, missing.status());
        assertEquals(ErrorCategory.NOT_FOUND, missing.category());
        assertFalse(missing.retryable());
    }

    // ----------------------------------------------------------------------------- simulator

    @Test
    void approvesAndDeclinesASimulatedTransaction() throws Exception {
        RecordingTransport transport = new RecordingTransport()
                .answer(Fixtures.json(200, Fixtures.payment()))
                .answer(Fixtures.json(200, Fixtures.payment()));
        Passerelle passerelle = new Passerelle(config(), transport);

        assertEquals("pay_1", passerelle.approveSimulated("tx_1").id());
        HttpRequest approve = transport.requests.get(0);
        assertEquals(HttpMethod.POST, approve.method());
        assertEquals("https://pay.example/v1/simulator/transactions/tx_1/approve", approve.uri().toString());
        assertEquals("Bearer " + SECRET, approve.headers().get("Authorization"));
        assertNull(approve.body());
        assertFalse(approve.headers().containsKey("Idempotency-Key"));

        assertEquals("pay_1", passerelle.declineSimulated("tx_1").id());
        assertEquals("https://pay.example/v1/simulator/transactions/tx_1/decline",
                transport.requests.get(1).uri().toString());
    }

    // ------------------------------------------------------------------------------- health

    @Test
    void checksTheHealthOfTheServerWithoutASecretKey() throws Exception {
        RecordingTransport transport = new RecordingTransport()
                .answer(Fixtures.json(200, "{\"status\":\"ok\"}"))
                .answer(Fixtures.json(503, "{\"status\":\"down\"}"));
        Passerelle passerelle = new Passerelle(config(), transport);

        passerelle.health();

        HttpRequest sent = transport.requests.get(0);
        assertEquals(HttpMethod.GET, sent.method());
        assertEquals("https://pay.example/health", sent.uri().toString());
        assertFalse(sent.headers().containsKey("Authorization"));
        assertNull(sent.body());

        ApiException down = assertThrows(ApiException.class, passerelle::health);
        assertEquals(503, down.status());
        assertEquals(ErrorCategory.SERVER, down.category());
    }

    // -------------------------------------------------------------------- arguments and config

    @Test
    void refusesABlankIdOrAnImpossibleLimitBeforeSendingAnything() {
        RecordingTransport transport = new RecordingTransport();
        Passerelle passerelle = new Passerelle(config(), transport);

        List<ThrowingCall> calls = List.of(
                () -> passerelle.getPayment(" "),
                () -> passerelle.getPayment(null),
                () -> passerelle.refreshPayment(null),
                () -> passerelle.listPaymentTransitions(""),
                () -> passerelle.getPayout(" "),
                () -> passerelle.refreshPayout(" "),
                () -> passerelle.listPayoutTransitions(" "),
                () -> passerelle.getRefund(" "),
                () -> passerelle.refreshRefund(" "),
                () -> passerelle.listRefundTransitions(" "),
                () -> passerelle.listPaymentRefunds(" "),
                () -> passerelle.getCheckout(" "),
                () -> passerelle.approveSimulated(" "),
                () -> passerelle.declineSimulated(" "));
        for (ThrowingCall call : calls) {
            assertThrows(IllegalArgumentException.class, call::run);
        }

        assertThrows(IllegalArgumentException.class, () -> passerelle.listPayments(0));
        assertThrows(IllegalArgumentException.class, () -> passerelle.listPayments(101));
        assertThrows(IllegalArgumentException.class, () -> passerelle.listPayouts(0));
        assertThrows(IllegalArgumentException.class, () -> passerelle.listPayouts(101));
        assertThrows(IllegalArgumentException.class, () -> passerelle.listRefunds(0));
        assertThrows(IllegalArgumentException.class, () -> passerelle.listRefunds(101));

        assertThrows(IllegalArgumentException.class, () -> passerelle.createPayment((TransactionRequest) null));
        assertThrows(IllegalArgumentException.class, () -> passerelle.createPayout((TransactionRequest) null));
        assertThrows(IllegalArgumentException.class, () -> passerelle.createRefund("pay_1", null));
        assertThrows(IllegalArgumentException.class, () -> passerelle.createRefund(null));

        assertTrue(transport.requests.isEmpty(), "nothing was sent for an argument the client refused");
    }

    @Test
    void makesAClientFromAConfigurationOrFromAUrlAndAKey() throws Exception {
        RecordingTransport transport = new RecordingTransport();
        PasserelleConfig config = config();
        Passerelle passerelle = new Passerelle(config, transport);

        assertSame(config, passerelle.config());
        assertEquals("https://pay.example", passerelle.config().baseUrl());

        Passerelle withDefaultTransport = new Passerelle(config);
        assertEquals("https://pay.example", withDefaultTransport.config().baseUrl());
        Passerelle shortest = new Passerelle("https://pay.example/", SECRET);
        assertEquals(SECRET, shortest.config().apiKey());
        assertTrue(shortest.config().retryPolicy().maxAttempts() == 1);

        assertThrows(IllegalArgumentException.class, () -> new Passerelle((PasserelleConfig) null));
        assertThrows(IllegalArgumentException.class, () -> new Passerelle(config, null));
        assertThrows(IllegalArgumentException.class, () -> new Passerelle(null, transport));
    }

    // ------------------------------------------------------------------------------ logging

    @Test
    void logsTheRequestTheResponseAndItsDurationWithoutTheSecretOrTheBody() throws Exception {
        RecordingLogger logger = new RecordingLogger(EnumSet.allOf(LogLevel.class));
        RecordingTransport transport = new RecordingTransport()
                .answer(withHeader(Fixtures.paymentAnswer(), "Idempotent-Replayed", "true"));
        Passerelle passerelle = new Passerelle(config(logger), transport);

        passerelle.createPayment(TransactionRequest.builder(15000, "XAF", PHONE)
                .metadata(Map.of("cart", "7é"))
                .idempotencyKey("key-1")
                .build());

        assertEquals(2, logger.events.size());
        LogEvent request = logger.events.get(0);
        LogEvent response = logger.events.get(1);
        assertEquals(LogLevel.DEBUG, request.level());
        assertEquals("request", request.fields().get("event"));
        assertEquals("POST", request.fields().get("method"));
        assertEquals("/v1/payments", request.fields().get("path"));
        assertEquals(true, request.fields().get("authenticated"));
        assertEquals("key-1", request.fields().get("idempotency_key"));
        assertEquals(30000L, request.fields().get("timeout_ms"));
        Map<?, ?> headers = (Map<?, ?>) request.fields().get("headers");
        assertEquals("***", headers.get("Authorization"));
        assertEquals("key-1", headers.get("Idempotency-Key"));
        assertTrue(((Number) request.fields().get("body_bytes")).intValue() > 0);

        assertEquals(LogLevel.INFO, response.level());
        assertEquals("response", response.fields().get("event"));
        assertEquals("POST", response.fields().get("method"));
        assertEquals("/v1/payments", response.fields().get("path"));
        assertEquals(201, response.fields().get("status"));
        assertEquals(true, response.fields().get("replayed"));
        assertEquals("key-1", response.fields().get("idempotency_key"));
        assertTrue(((Number) response.fields().get("duration_ms")).longValue() >= 0);
        assertTrue(((Number) response.fields().get("response_bytes")).intValue() > 0);

        String everything = logger.events.toString() + logger.events.get(0).fields() + logger.events.get(1).fields();
        assertFalse(everything.contains(SECRET));
        assertFalse(everything.contains(PHONE));
        assertFalse(everything.contains("7é"));
    }

    @Test
    void logsAnApiRefusalWithItsCategoryAndWithoutDuplicatingTheResponse() {
        RecordingLogger logger = new RecordingLogger(EnumSet.allOf(LogLevel.class));
        RecordingTransport transport = new RecordingTransport()
                .answer(Fixtures.errorAnswer(400, "invalid_request", "amount must be positive", "amount"));
        Passerelle passerelle = new Passerelle(config(logger), transport);

        assertThrows(ApiException.class, () -> passerelle.createPayment(
                TransactionRequest.builder(500, "XAF", PHONE).idempotencyKey("key-1").build()));

        assertEquals(2, logger.events.size());
        assertEquals("request", logger.events.get(0).fields().get("event"));
        LogEvent failure = logger.events.get(1);
        assertEquals(LogLevel.WARN, failure.level());
        assertEquals("api_error", failure.fields().get("event"));
        assertEquals(400, failure.fields().get("status"));
        assertEquals("invalid_request", failure.fields().get("error_type"));
        assertEquals("VALIDATION", failure.fields().get("error_category"));
        assertEquals("amount", failure.fields().get("param"));
        assertEquals("key-1", failure.fields().get("idempotency_key"));
        assertTrue(failure.error().isPresent());
        assertEquals("amount must be positive", failure.error().get().getMessage());
    }

    @Test
    void logsANetworkFailureAndAnAnswerItCouldNotRead() {
        RecordingLogger logger = new RecordingLogger(EnumSet.allOf(LogLevel.class));
        RecordingTransport transport = new RecordingTransport()
                .fail(new NetworkException("connection cut", null))
                .answer(Fixtures.json(200, "{\"id\":\"pay_1\"}"));
        Passerelle passerelle = new Passerelle(config(logger), transport);

        assertThrows(NetworkException.class, () -> passerelle.getPayment("pay_1"));
        LogEvent network = logger.events.get(logger.events.size() - 1);
        assertEquals(LogLevel.WARN, network.level());
        assertEquals("network_error", network.fields().get("event"));
        assertEquals("/v1/payments/pay_1", network.fields().get("path"));
        assertEquals("GET", network.fields().get("method"));
        assertEquals(true, network.fields().containsKey("duration_ms"));
        assertTrue(network.error().isPresent());
        assertEquals("connection cut", network.error().get().getMessage());

        int before = logger.events.size();
        assertThrows(JsonException.class, () -> passerelle.getPayment("pay_1"));
        LogEvent invalid = logger.events.get(logger.events.size() - 1);
        assertEquals(before + 3, logger.events.size());
        assertEquals("request", logger.events.get(before).fields().get("event"));
        assertEquals("response", logger.events.get(before + 1).fields().get("event"));
        assertEquals(LogLevel.ERROR, invalid.level());
        assertEquals("invalid_response", invalid.fields().get("event"));
        assertEquals("GET", invalid.fields().get("method"));
        assertEquals("/v1/payments/pay_1", invalid.fields().get("path"));
        assertTrue(invalid.error().isPresent());
        assertTrue(invalid.error().get() instanceof JsonException);
    }

    @Test
    void doesNotBuildOrWriteLogsForLevelsThatAreDisabled() throws Exception {
        RecordingTransport transport = new RecordingTransport()
                .answer(Fixtures.paymentAnswer())
                .answer(Fixtures.paymentAnswer())
                .answer(Fixtures.paymentAnswer());
        RecordingLogger none = new RecordingLogger(EnumSet.noneOf(LogLevel.class));
        new Passerelle(config(none), transport).getPayment("pay_1");
        assertEquals(0, none.events.size());

        RecordingLogger debugOnly = new RecordingLogger(EnumSet.of(LogLevel.DEBUG));
        new Passerelle(config(debugOnly), transport).getPayment("pay_1");
        assertEquals(1, debugOnly.events.size());
        assertEquals("request", debugOnly.events.get(0).fields().get("event"));

        RecordingLogger infoOnly = new RecordingLogger(EnumSet.of(LogLevel.INFO));
        new Passerelle(config(infoOnly), transport).getPayment("pay_1");
        assertEquals(1, infoOnly.events.size());
        assertEquals("response", infoOnly.events.get(0).fields().get("event"));
    }

    @Test
    void aPublicRequestIsLoggedAsSuchAndCarriesNoAuthorizationHeader() throws Exception {
        RecordingLogger logger = new RecordingLogger(EnumSet.of(LogLevel.DEBUG));
        RecordingTransport transport = new RecordingTransport().answer(Fixtures.json(200, Fixtures.checkout()));
        new Passerelle(config(logger), transport).getCheckout("pay_1");

        LogEvent request = logger.events.get(0);
        assertEquals(false, request.fields().get("authenticated"));
        Map<?, ?> headers = (Map<?, ?>) request.fields().get("headers");
        assertFalse(headers.containsKey("Authorization"));
    }

    @Test
    void retriesAServerErrorWithTheSameRequestKeyAndBody() throws Exception {
        RecordingTransport transport = new RecordingTransport()
                .answer(Fixtures.json(503, "{\"error\":{\"type\":\"operator_error\",\"message\":\"busy\"}}"))
                .answer(Fixtures.paymentAnswer());
        RecordingSleeper sleeper = new RecordingSleeper();
        PasserelleConfig config = PasserelleConfig.builder("https://pay.example", SECRET)
                .retryPolicy(RetryPolicy.builder()
                        .maxAttempts(2)
                        .initialBackoff(Duration.ofMillis(1))
                        .jitter(0)
                        .build())
                .build();
        Passerelle passerelle = new Passerelle(config, transport, new Random(1), sleeper);

        Transaction payment = passerelle.createPayment(
                TransactionRequest.builder(500, "XAF", PHONE).idempotencyKey("retry-key").build());

        assertEquals("pay_1", payment.id());
        assertEquals(2, transport.requests.size());
        HttpRequest first = transport.requests.get(0);
        HttpRequest second = transport.requests.get(1);
        assertEquals(first.headers().get("Idempotency-Key"), second.headers().get("Idempotency-Key"));
        assertEquals("retry-key", second.headers().get("Idempotency-Key"));
        assertEquals(bodyOf(first), bodyOf(second));
        assertEquals(List.of(Duration.ofMillis(1)), sleeper.waits);
    }

    @Test
    void aNonReplayedAnswerIsLoggedAsNotReplayed() throws Exception {
        RecordingLogger logger = new RecordingLogger(EnumSet.of(LogLevel.INFO));
        RecordingTransport transport = new RecordingTransport().answer(Fixtures.paymentAnswer());
        new Passerelle(config(logger), transport).getPayment("pay_1");
        assertEquals(false, logger.events.get(0).fields().get("replayed"));
    }

    // -------------------------------------------------------------------------------- helpers

    @FunctionalInterface
    private interface ThrowingCall {
        void run() throws Exception;
    }

    private static final class RecordingTransport implements Transport {

        private final List<HttpRequest> requests = new ArrayList<>();
        private final Deque<Object> answers = new ArrayDeque<>();

        private RecordingTransport answer(HttpResponse response) {
            answers.addLast(response);
            return this;
        }

        private RecordingTransport fail(NetworkException failure) {
            answers.addLast(failure);
            return this;
        }

        @Override
        public HttpResponse send(HttpRequest request) throws NetworkException {
            requests.add(request);
            Object next = answers.isEmpty() ? null : answers.removeFirst();
            if (next instanceof NetworkException) {
                throw (NetworkException) next;
            }
            if (next == null) {
                throw new AssertionError("the test did not script an answer for " + request.uri());
            }
            return (HttpResponse) next;
        }
    }

    private static final class RecordingLogger implements PasserelleLogger {

        private final Set<LogLevel> enabled;
        private final List<LogEvent> events = new ArrayList<>();

        private RecordingLogger(Set<LogLevel> enabled) {
            this.enabled = enabled;
        }

        @Override
        public void log(LogEvent event) {
            events.add(event);
        }

        @Override
        public boolean isEnabled(LogLevel level) {
            return enabled.contains(level);
        }
    }

    private static final class RecordingSleeper implements Sleeper {

        private final List<Duration> waits = new ArrayList<>();

        @Override
        public void sleep(Duration duration) {
            waits.add(duration);
        }
    }
}
