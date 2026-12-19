package co.nativia.passerelle;

import co.nativia.passerelle.config.PasserelleConfig;
import co.nativia.passerelle.config.RetryPolicy;
import co.nativia.passerelle.error.ApiException;
import co.nativia.passerelle.error.ErrorCategory;
import co.nativia.passerelle.error.ErrorType;
import co.nativia.passerelle.error.NetworkException;
import co.nativia.passerelle.model.Checkout;
import co.nativia.passerelle.model.ConfiguredOperator;
import co.nativia.passerelle.model.Operator;
import co.nativia.passerelle.model.Scenario;
import co.nativia.passerelle.model.Status;
import co.nativia.passerelle.model.Transaction;
import co.nativia.passerelle.model.TransactionKind;
import co.nativia.passerelle.model.Transition;
import co.nativia.passerelle.request.RefundRequest;
import co.nativia.passerelle.request.TransactionRequest;
import co.nativia.passerelle.util.Json;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * End to end against a real HTTP server: the real JDK transport, real sockets, real JSON bytes.
 *
 * <p>The server in this test speaks the subset of the contract the flows below use; it checks the
 * {@code Authorization} header, stores what was created and replays idempotent answers the way
 * Passerelle does.
 */
class PasserelleHttpIT {

    private static final String API_KEY = "sk_test_integration";

    private LocalApi api;
    private Passerelle client;

    @BeforeEach
    void startServer() throws IOException {
        api = new LocalApi();
        api.start();
        client = new Passerelle(api.url(), API_KEY);
    }

    @AfterEach
    void stopServer() {
        api.stop();
    }

    @Test
    void createsReadsRefreshesAndRefundsOverRealHttp() throws Exception {
        TransactionRequest request = TransactionRequest.builder(15000, "XAF", "+237670000000")
                .reference("CMD-1042")
                .description("Order 1042")
                .metadata(Map.of("cart", "7é"))
                .idempotencyKey("it-payment-1")
                .build();

        Transaction payment = client.createPayment(request);

        assertEquals("pay_1", payment.id());
        assertEquals(TransactionKind.PAYMENT, payment.kind().known().get());
        assertEquals(Status.PENDING, payment.status().known().get());
        assertEquals(15000, payment.amount());
        assertEquals("XAF", payment.currency());
        assertEquals(Operator.MTN_MOMO, payment.operator().known().get());
        assertEquals("+237670000000", payment.phone());
        assertEquals(Map.of("cart", "7é"), payment.metadata());
        assertEquals("CMD-1042", payment.reference().get());

        Transaction replay = client.createPayment(request);
        assertEquals(payment.id(), replay.id(), "the same key and body gives back the same payment");
        assertEquals(1, api.paymentsSnapshot().size(), "nothing was created twice");

        List<RequestRecord> creates = api.recordsFor("POST", "/v1/payments");
        assertEquals(2, creates.size());
        assertEquals("it-payment-1", creates.get(0).idempotencyKey);
        assertEquals(creates.get(0).idempotencyKey, creates.get(1).idempotencyKey);
        assertEquals(creates.get(0).body, creates.get(1).body);
        assertEquals("Bearer " + API_KEY, creates.get(0).authorization);
        assertEquals("application/json", creates.get(0).contentType);
        assertTrue(creates.get(0).body.contains("7é") || creates.get(0).body.contains("\\u00e9"));

        assertEquals(payment.id(), client.getPayment(payment.id()).id());
        assertEquals("pay_1", client.getPayment(payment.id()).raw().get("id"));

        Transaction refreshed = client.refreshPayment(payment.id());
        assertEquals(Status.SUCCEEDED, refreshed.status().known().get());

        List<Transition> transitions = client.listPaymentTransitions(payment.id());
        assertEquals(1, transitions.size());
        assertEquals(payment.id(), transitions.get(0).transactionId());
        assertEquals("GET", api.last("GET", "/v1/payments/pay_1/transitions").method);

        List<Transaction> payments = client.listPayments(10);
        assertEquals(1, payments.size());
        assertEquals(payment.id(), payments.get(0).id());
        assertEquals("limit=10", api.last("GET", "/v1/payments").query);
        assertEquals(1, client.listPayments().size());

        Transaction refund = client.createRefund(payment.id(), RefundRequest.builder()
                .amount(5000).reason("Article returned").idempotencyKey("it-refund-1").build());
        assertEquals("refund_1", refund.id());
        assertEquals(TransactionKind.REFUND, refund.kind().known().get());
        assertEquals(payment.id(), refund.paymentId().get());
        assertEquals(5000, refund.amount());
        assertEquals(Status.SUCCEEDED, refund.status().known().get());

        Transaction secondRefund = client.createRefund(payment.id());
        assertEquals(10000, secondRefund.amount(), "without an amount the rest is refunded");

        assertEquals(2, client.listPaymentRefunds(payment.id()).size());
        assertEquals(2, client.listRefunds().size());
        assertEquals(1, client.listRefunds(1).size());
        assertEquals("refund_1", client.getRefund("refund_1").id());
        assertEquals(Status.SUCCEEDED, client.refreshRefund("refund_1").status().known().get());
        assertFalse(client.listRefundTransitions("refund_1").isEmpty());
    }

    @Test
    void listsOperatorsAndScenariosLoadsACheckoutAndChecksHealth() throws Exception {
        Transaction payment = client.createPayment(TransactionRequest.builder(500, "XOF", "+221770000000")
                .idempotencyKey("it-payment-2").build());

        List<ConfiguredOperator> operators = client.listOperators();
        assertEquals(1, operators.size());
        assertEquals(Operator.MTN_MOMO, operators.get(0).operator().known().get());
        assertEquals(List.of("XAF", "XOF"), operators.get(0).currencies());
        assertTrue(operators.get(0).payouts());

        List<Scenario> scenarios = client.listScenarios();
        assertEquals(1, scenarios.size());
        assertEquals("insufficient_funds", scenarios.get(0).name());

        Checkout checkout = client.getCheckout(payment.id());
        assertEquals(payment.id(), checkout.id());
        assertEquals(500, checkout.amount());
        assertEquals(Status.PENDING, checkout.status().known().get());
        assertTrue(checkout.phone().contains("*"));
        assertFalse(checkout.phone().contains("770000000"));

        client.health();

        RequestRecord checkoutCall = api.last("GET", "/v1/checkout/" + payment.id());
        assertNull(checkoutCall.authorization, "the checkout view needs no secret key");
        RequestRecord healthCall = api.last("GET", "/health");
        assertNull(healthCall.authorization, "health needs no secret key");
        RequestRecord operatorsCall = api.last("GET", "/v1/operators");
        assertEquals("Bearer " + API_KEY, operatorsCall.authorization);
        assertEquals("Bearer " + API_KEY, api.last("GET", "/v1/simulator/scenarios").authorization);
    }

    @Test
    void approvesAndDeclinesAPendingPaymentThroughTheSimulatorEndpoints() throws Exception {
        Transaction payment = client.createPayment(TransactionRequest.builder(500, "XAF", "+237670000000")
                .idempotencyKey("it-payment-3").build());

        Transaction approved = client.approveSimulated(payment.id());
        assertEquals(Status.SUCCEEDED, approved.status().known().get());
        assertEquals(payment.id(), approved.id());
        assertEquals("Bearer " + API_KEY, api.last("POST",
                "/v1/simulator/transactions/" + payment.id() + "/approve").authorization);

        Transaction other = client.createPayment(TransactionRequest.builder(500, "XAF", "+237670000001")
                .idempotencyKey("it-payment-4").build());
        Transaction declined = client.declineSimulated(other.id());
        assertEquals(Status.FAILED, declined.status().known().get());
        assertEquals("rejected_by_user", declined.failureCode().get().id());
    }

    @Test
    void turnsRealRefusalsIntoTheRightCategories() throws Exception {
        ApiException invalid = assertThrows(ApiException.class, () -> client.createPayment(
                TransactionRequest.builder(500, "XAF", "not-a-phone").idempotencyKey("it-bad-phone").build()));
        assertEquals(400, invalid.status());
        assertEquals(ErrorType.INVALID_REQUEST, invalid.type().get());
        assertEquals("phone", invalid.param().get());
        assertEquals(ErrorCategory.VALIDATION, invalid.category());
        assertFalse(invalid.retryable());
        assertEquals("it-bad-phone", invalid.idempotencyKey());

        ApiException unknown = assertThrows(ApiException.class, () -> client.getPayment("pay_unknown"));
        assertEquals(404, unknown.status());
        assertEquals(ErrorCategory.NOT_FOUND, unknown.category());
        assertNull(unknown.idempotencyKey());

        ApiException operator = assertThrows(ApiException.class, () -> client.createPayment(
                TransactionRequest.builder(500, "XAF", "+237670000011").idempotencyKey("it-operator-down").build()));
        assertEquals(502, operator.status());
        assertEquals(ErrorType.OPERATOR_ERROR, operator.type().get());
        assertEquals(ErrorCategory.OPERATOR, operator.category());
        assertTrue(operator.retryable());
        assertEquals("it-operator-down", operator.idempotencyKey());

        Passerelle wrongKey = new Passerelle(api.url(), "sk_wrong");
        ApiException unauthorized = assertThrows(ApiException.class, wrongKey::listPayments);
        assertEquals(401, unauthorized.status());
        assertEquals(ErrorType.AUTHENTICATION_ERROR, unauthorized.type().get());
        assertEquals(ErrorCategory.AUTHENTICATION, unauthorized.category());
        assertFalse(unauthorized.retryable());

        client.createPayment(TransactionRequest.builder(500, "XAF", "+237670000000")
                .idempotencyKey("it-conflict").build());
        ApiException conflict = assertThrows(ApiException.class, () -> client.createPayment(
                TransactionRequest.builder(600, "XAF", "+237670000000").idempotencyKey("it-conflict").build()));
        assertEquals(409, conflict.status());
        assertEquals(ErrorType.IDEMPOTENCY_CONFLICT, conflict.type().get());
        assertEquals(ErrorCategory.CONFLICT, conflict.category());
        assertFalse(conflict.retryable());
    }

    @Test
    void retriesATransientServerErrorWithTheSameKeyAndTheSameBody() throws Exception {
        PasserelleConfig config = PasserelleConfig.builder(api.url(), API_KEY)
                .retryPolicy(RetryPolicy.builder()
                        .maxAttempts(2)
                        .initialBackoff(Duration.ofMillis(10))
                        .jitter(0)
                        .build())
                .build();
        Passerelle retrying = new Passerelle(config);

        Transaction payment = retrying.createPayment(TransactionRequest.builder(500, "XAF", "+237670000005")
                .idempotencyKey("it-retry").build());

        assertEquals("pay_1", payment.id());
        List<RequestRecord> attempts = api.recordsFor("POST", "/v1/payments");
        assertEquals(2, attempts.size());
        assertEquals("it-retry", attempts.get(0).idempotencyKey);
        assertEquals(attempts.get(0).idempotencyKey, attempts.get(1).idempotencyKey);
        assertEquals(attempts.get(0).body, attempts.get(1).body);
        assertEquals(1, api.paymentsSnapshot().size(), "the failed first attempt created nothing");
        assertTrue(api.paymentsSnapshot().containsKey(payment.id()));
    }

    @Test
    void aTooSlowAnswerBecomesANetworkExceptionWithoutAKey() {
        PasserelleConfig config = PasserelleConfig.builder(api.url(), API_KEY)
                .connectTimeout(Duration.ofSeconds(1))
                .requestTimeout(Duration.ofMillis(80))
                .build();

        NetworkException failure = assertThrows(NetworkException.class,
                () -> new Passerelle(config).getPayment("pay_slow"));

        assertNull(failure.idempotencyKey(), "a read creates nothing, so it has no key");
        assertNotNull(failure.getCause());
        assertTrue(failure.getCause() instanceof IOException);
        assertTrue(failure.getMessage().startsWith("GET " + api.url() + "/v1/payments/pay_slow"));
    }

    @Test
    void listsEveryPaymentOfTheServerNewestFirst() throws Exception {
        client.createPayment(TransactionRequest.builder(100, "XAF", "+237670000000").idempotencyKey("it-list-1").build());
        client.createPayment(TransactionRequest.builder(200, "XAF", "+237670000000").idempotencyKey("it-list-2").build());

        List<Transaction> payments = client.listPayments(2);

        assertEquals(List.of("pay_2", "pay_1"), payments.stream().map(Transaction::id).collect(java.util.stream.Collectors.toList()));
        assertEquals(1, client.listPayments(1).size());
        assertEquals(2, client.listPayments(100).size());
    }

    // ------------------------------------------------------------------------- the local server

    /** A request the server received, kept so a test can check what really went on the wire. */
    static final class RequestRecord {

        final String method;
        final String path;
        final String query;
        final String authorization;
        final String idempotencyKey;
        final String contentType;
        final String body;

        private RequestRecord(String method, String path, String query, String authorization,
                String idempotencyKey, String contentType, String body) {
            this.method = method;
            this.path = path;
            this.query = query;
            this.authorization = authorization;
            this.idempotencyKey = idempotencyKey;
            this.contentType = contentType;
            this.body = body;
        }
    }

    /** A tiny Passerelle for real HTTP: enough routes for the flows above. */
    private static final class LocalApi {

        private final HttpServer server;
        private final ExecutorService executor = Executors.newCachedThreadPool();
        private final List<RequestRecord> records = Collections.synchronizedList(new ArrayList<>());
        private final Map<String, Map<String, Object>> payments = new ConcurrentHashMap<>();
        private final Map<String, Map<String, Object>> refunds = new ConcurrentHashMap<>();
        private final List<Map<String, Object>> paymentOrder = Collections.synchronizedList(new ArrayList<>());
        private final List<Map<String, Object>> refundOrder = Collections.synchronizedList(new ArrayList<>());
        private final Map<String, String> idsByKey = new ConcurrentHashMap<>();
        private final Map<String, String> bodiesByKey = new ConcurrentHashMap<>();
        private final Map<String, Long> refunded = new ConcurrentHashMap<>();
        private final AtomicInteger paymentSequence = new AtomicInteger();
        private final AtomicInteger refundSequence = new AtomicInteger();
        private final AtomicInteger flakyAttempts = new AtomicInteger();

        private LocalApi() throws IOException {
            server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            server.createContext("/", this::route);
            server.setExecutor(executor);
        }

        private void start() {
            server.start();
        }

        private void stop() {
            server.stop(0);
            executor.shutdownNow();
        }

        private String url() {
            return "http://127.0.0.1:" + server.getAddress().getPort();
        }

        private Map<String, Map<String, Object>> paymentsSnapshot() {
            return new LinkedHashMap<>(payments);
        }

        private List<RequestRecord> recordsFor(String method, String path) {
            List<RequestRecord> out = new ArrayList<>();
            synchronized (records) {
                for (RequestRecord record : records) {
                    if (record.method.equals(method) && record.path.equals(path)) {
                        out.add(record);
                    }
                }
            }
            return out;
        }

        private RequestRecord last(String method, String path) {
            List<RequestRecord> matching = recordsFor(method, path);
            if (matching.isEmpty()) {
                throw new AssertionError("no " + method + " " + path + " was received");
            }
            return matching.get(matching.size() - 1);
        }

        private void route(HttpExchange exchange) throws IOException {
            String method = exchange.getRequestMethod();
            URI uri = exchange.getRequestURI();
            String path = uri.getPath();
            byte[] raw = exchange.getRequestBody().readAllBytes();
            String authorization = exchange.getRequestHeaders().getFirst("Authorization");
            String key = exchange.getRequestHeaders().getFirst("Idempotency-Key");
            String contentType = exchange.getRequestHeaders().getFirst("Content-Type");
            records.add(new RequestRecord(method, path, uri.getRawQuery(), authorization, key, contentType,
                    new String(raw, StandardCharsets.UTF_8)));
            try {
                if (path.equals("/health")) {
                    respond(exchange, 200, "{\"status\":\"ok\"}");
                    return;
                }
                if (!path.startsWith("/v1/")) {
                    notFound(exchange, path);
                    return;
                }
                if (path.startsWith("/v1/checkout/")) {
                    checkout(exchange, path.substring("/v1/checkout/".length()));
                    return;
                }
                if (!("Bearer " + API_KEY).equals(authorization)) {
                    respondError(exchange, 401, "authentication_error", "Wrong secret key", null);
                    return;
                }
                if (path.equals("/v1/simulator/scenarios") && method.equals("GET")) {
                    respondList(exchange, List.of(Fixtures.scenario()), 200);
                    return;
                }
                if (path.startsWith("/v1/simulator/transactions/")) {
                    simulate(exchange, path.substring("/v1/simulator/transactions/".length()));
                    return;
                }
                String[] parts = path.split("/");
                if (parts.length < 3) {
                    notFound(exchange, path);
                    return;
                }
                String resource = parts[2];
                String id = parts.length > 3 ? parts[3] : null;
                String action = parts.length > 4 ? parts[4] : null;
                switch (resource) {
                    case "payments":
                        paymentsRoute(exchange, method, id, action, raw, key);
                        return;
                    case "payouts":
                        notFound(exchange, path);
                        return;
                    case "refunds":
                        refundsRoute(exchange, method, id, action);
                        return;
                    case "operators":
                        if (method.equals("GET") && id == null) {
                            respondList(exchange, List.of(Fixtures.operator()), 200);
                            return;
                        }
                        notFound(exchange, path);
                        return;
                    default:
                        notFound(exchange, path);
                }
            } finally {
                exchange.close();
            }
        }

        private void paymentsRoute(HttpExchange exchange, String method, String id, String action,
                byte[] raw, String key) throws IOException {
            if (id == null) {
                if (method.equals("POST")) {
                    createPayment(exchange, raw, key);
                    return;
                }
                if (method.equals("GET")) {
                    respondList(exchange, newestFirst(paymentOrder, exchange.getRequestURI().getRawQuery()), 200);
                    return;
                }
            } else if (action == null && method.equals("GET")) {
                if (id.equals("pay_slow")) {
                    sleep(600);
                    respondError(exchange, 404, "not_found", "Nothing of that id", null);
                    return;
                }
                Map<String, Object> payment = payments.get(id);
                if (payment == null) {
                    respondError(exchange, 404, "not_found", "Nothing of that id", null);
                    return;
                }
                respond(exchange, 200, payment);
                return;
            } else if (action != null && action.equals("refresh") && method.equals("POST")) {
                Map<String, Object> payment = payments.get(id);
                if (payment == null) {
                    respondError(exchange, 404, "not_found", "Nothing of that id", null);
                    return;
                }
                payment.put("status", "succeeded");
                respond(exchange, 200, payment);
                return;
            } else if (action != null && action.equals("transitions") && method.equals("GET")) {
                Map<String, Object> payment = payments.get(id);
                if (payment == null) {
                    respondError(exchange, 404, "not_found", "Nothing of that id", null);
                    return;
                }
                respondList(exchange, List.of(transition(id, String.valueOf(payment.get("status")))), 200);
                return;
            } else if (action != null && action.equals("refunds")) {
                if (method.equals("POST") && id != null) {
                    createRefund(exchange, id, raw, key);
                    return;
                }
                if (method.equals("GET") && id != null) {
                    respondList(exchange, refundsFor(id), 200);
                    return;
                }
            }
            notFound(exchange, exchange.getRequestURI().getPath());
        }

        private void refundsRoute(HttpExchange exchange, String method, String id, String action) throws IOException {
            if (id == null && method.equals("GET")) {
                respondList(exchange, newestFirst(refundOrder, exchange.getRequestURI().getRawQuery()), 200);
                return;
            }
            Map<String, Object> refund = id == null ? null : refunds.get(id);
            if (refund == null) {
                respondError(exchange, 404, "not_found", "Nothing of that id", null);
                return;
            }
            if (action == null && method.equals("GET")) {
                respond(exchange, 200, refund);
                return;
            }
            if (action != null && action.equals("refresh") && method.equals("POST")) {
                respond(exchange, 200, refund);
                return;
            }
            if (action != null && action.equals("transitions") && method.equals("GET")) {
                respondList(exchange, List.of(transition(id, String.valueOf(refund.get("status")))), 200);
                return;
            }
            notFound(exchange, exchange.getRequestURI().getPath());
        }

        private void checkout(HttpExchange exchange, String id) throws IOException {
            Map<String, Object> payment = payments.get(id);
            if (payment == null) {
                respondError(exchange, 404, "not_found", "Nothing of that id", null);
                return;
            }
            Map<String, Object> view = Fixtures.checkout();
            view.put("id", id);
            view.put("amount", payment.get("amount"));
            view.put("currency", payment.get("currency"));
            view.put("operator", payment.get("operator"));
            view.put("phone", "+237 6******00");
            view.put("reference", payment.get("reference"));
            view.put("status", payment.get("status"));
            view.put("failure_code", payment.get("failure_code"));
            view.put("next_action", payment.get("next_action"));
            view.put("livemode", payment.get("livemode"));
            respond(exchange, 200, view);
        }

        private void simulate(HttpExchange exchange, String rest) throws IOException {
            String[] parts = rest.split("/");
            if (parts.length != 2) {
                notFound(exchange, exchange.getRequestURI().getPath());
                return;
            }
            Map<String, Object> payment = payments.get(parts[0]);
            if (payment == null) {
                respondError(exchange, 404, "not_found", "Nothing of that id", null);
                return;
            }
            if (parts[1].equals("approve")) {
                payment.put("status", "succeeded");
            } else if (parts[1].equals("decline")) {
                payment.put("status", "failed");
                payment.put("failure_code", "rejected_by_user");
            } else {
                notFound(exchange, exchange.getRequestURI().getPath());
                return;
            }
            respond(exchange, 200, payment);
        }

        private void createPayment(HttpExchange exchange, byte[] raw, String key) throws IOException {
            String bodyText = new String(raw, StandardCharsets.UTF_8);
            Map<String, Object> body;
            try {
                body = Json.parseObject(bodyText);
            } catch (RuntimeException notAnObject) {
                respondError(exchange, 400, "invalid_request", "Body must be a JSON object", null);
                return;
            }
            String previousId = key == null ? null : idsByKey.get(key);
            if (previousId != null) {
                if (!bodiesByKey.get(key).equals(bodyText)) {
                    respondError(exchange, 409, "idempotency_conflict",
                            "This key was already used with a different request", null);
                    return;
                }
                exchange.getResponseHeaders().set("Idempotent-Replayed", "true");
                respond(exchange, 200, payments.get(previousId));
                return;
            }
            Object amount = body.get("amount");
            String phone = Json.str(body, "phone");
            String currency = Json.str(body, "currency");
            if (!(amount instanceof Number) || ((Number) amount).longValue() < 1) {
                respondError(exchange, 400, "invalid_request",
                        "amount must be a positive integer in the smallest currency unit", "amount");
                return;
            }
            if (phone == null || !phone.startsWith("+") || phone.length() < 8) {
                respondError(exchange, 400, "invalid_request",
                        "phone must be in international format, e.g. +237670000000", "phone");
                return;
            }
            if (currency == null || !currency.matches("[A-Z]{3}")) {
                respondError(exchange, 400, "invalid_request", "currency must be an ISO 4217 code such as XAF", "currency");
                return;
            }
            if (phone.endsWith("0005") && flakyAttempts.getAndIncrement() == 0) {
                respondError(exchange, 503, "operator_error", "The operator is busy, try again", null);
                return;
            }
            if (phone.endsWith("0011")) {
                respondError(exchange, 502, "operator_error", "The operator could not be reached", null);
                return;
            }
            String operator = Json.str(body, "operator") == null ? "mtn_momo" : Json.str(body, "operator");
            String txId = "pay_" + paymentSequence.incrementAndGet();
            Map<String, Object> payment = Fixtures.payment();
            payment.put("id", txId);
            payment.put("amount", ((Number) amount).longValue());
            payment.put("currency", currency);
            payment.put("phone", phone);
            payment.put("operator", operator);
            payment.put("reference", body.get("reference"));
            payment.put("description", body.get("description"));
            payment.put("metadata", body.get("metadata") instanceof Map ? body.get("metadata") : new LinkedHashMap<>());
            if (operator.equals("wave")) {
                Map<String, Object> action = new LinkedHashMap<>();
                action.put("type", "redirect");
                action.put("url", url() + "/checkout/" + txId);
                payment.put("next_action", action);
            }
            payments.put(txId, payment);
            paymentOrder.add(payment);
            if (key != null) {
                idsByKey.put(key, txId);
                bodiesByKey.put(key, bodyText);
            }
            respond(exchange, 201, payment);
        }

        private void createRefund(HttpExchange exchange, String paymentId, byte[] raw, String key) throws IOException {
            Map<String, Object> payment = payments.get(paymentId);
            if (payment == null) {
                respondError(exchange, 404, "not_found", "Nothing of that id", null);
                return;
            }
            if (!"succeeded".equals(payment.get("status"))) {
                respondError(exchange, 400, "invalid_request",
                        "Only a succeeded payment can be refunded; this one is " + payment.get("status"), null);
                return;
            }
            Map<String, Object> body = raw.length == 0
                    ? new LinkedHashMap<>()
                    : Json.parseObject(new String(raw, StandardCharsets.UTF_8));
            long left = ((Number) payment.get("amount")).longValue() - refunded.getOrDefault(paymentId, 0L);
            Object asked = body.get("amount");
            long amount = asked instanceof Number ? ((Number) asked).longValue() : left;
            if (amount < 1) {
                respondError(exchange, 400, "invalid_request",
                        "amount must be a positive integer in the smallest currency unit", "amount");
                return;
            }
            if (amount > left) {
                respondError(exchange, 400, "invalid_request",
                        "amount is more than what is left to refund (" + left + ")", "amount");
                return;
            }
            String id = "refund_" + refundSequence.incrementAndGet();
            Map<String, Object> refund = Fixtures.payment();
            refund.put("id", id);
            refund.put("object", "refund");
            refund.put("amount", amount);
            refund.put("amount_refunded", 0);
            refund.put("payment_id", paymentId);
            refund.put("status", "succeeded");
            refund.put("metadata", body.get("metadata") instanceof Map ? body.get("metadata") : new LinkedHashMap<>());
            refund.put("reference", null);
            refund.put("description", Json.str(body, "reason"));
            refunds.put(id, refund);
            refundOrder.add(refund);
            refunded.merge(paymentId, amount, Long::sum);
            payment.put("amount_refunded", refunded.get(paymentId));
           respond(exchange, 201, refund);
        }

        private List<Map<String, Object>> refundsFor(String paymentId) {
            List<Map<String, Object>> out = new ArrayList<>();
            synchronized (refundOrder) {
                for (Map<String, Object> refund : refundOrder) {
                    if (paymentId.equals(refund.get("payment_id"))) {
                        out.add(refund);
                    }
                }
            }
            Collections.reverse(out);
            return out;
        }

        private static Map<String, Object> transition(String transactionId, String to) {
            Map<String, Object> transition = Fixtures.transition();
            transition.put("transaction_id", transactionId);
            transition.put("to", to);
            return transition;
        }

        private static List<Map<String, Object>> newestFirst(List<Map<String, Object>> order, String query) {
            int limit = 20;
            if (query != null) {
                for (String pair : query.split("&")) {
                    int equals = pair.indexOf('=');
                    if (equals > 0 && pair.substring(0, equals).equals("limit")) {
                        try {
                            limit = Integer.parseInt(pair.substring(equals + 1));
                        } catch (NumberFormatException ignored) {
                            // keep the default
                        }
                    }
                }
            }
            List<Map<String, Object>> out;
            synchronized (order) {
                out = new ArrayList<>(order);
            }
            Collections.reverse(out);
            return out.size() <= limit ? out : new ArrayList<>(out.subList(0, limit));
        }

        private static void respond(HttpExchange exchange, int status, Map<String, Object> body) throws IOException {
            respond(exchange, status, Json.write(body));
        }

        private static void respond(HttpExchange exchange, int status, String body) throws IOException {
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
            exchange.sendResponseHeaders(status, bytes.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(bytes);
            }
        }

        private static void respondList(HttpExchange exchange, List<? extends Map<String, Object>> data, int status)
                throws IOException {
            Map<String, Object> list = new LinkedHashMap<>();
            list.put("object", "list");
            list.put("data", new ArrayList<Object>(data));
            respond(exchange, status, list);
        }

        private static void respondError(HttpExchange exchange, int status, String type, String message, String param)
                throws IOException {
            respond(exchange, status, Fixtures.error(type, message, param));
        }

        private static void notFound(HttpExchange exchange, String path) throws IOException {
            respondError(exchange, 404, "not_found", "No route for " + path, null);
        }

        private static void sleep(long millis) {
            try {
                Thread.sleep(millis);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
            }
        }
    }
}
