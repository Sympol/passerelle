package co.nativia.passerelle;

import co.nativia.passerelle.config.PasserelleConfig;
import co.nativia.passerelle.error.ApiException;
import co.nativia.passerelle.error.NetworkException;
import co.nativia.passerelle.error.PasserelleException;
import co.nativia.passerelle.http.HttpMethod;
import co.nativia.passerelle.http.HttpRequest;
import co.nativia.passerelle.http.HttpResponse;
import co.nativia.passerelle.http.JdkHttpTransport;
import co.nativia.passerelle.http.Transport;
import co.nativia.passerelle.logging.LogEvent;
import co.nativia.passerelle.logging.LogLevel;
import co.nativia.passerelle.logging.PasserelleLogger;
import co.nativia.passerelle.logging.Redactor;
import co.nativia.passerelle.model.Checkout;
import co.nativia.passerelle.model.ConfiguredOperator;
import co.nativia.passerelle.model.Scenario;
import co.nativia.passerelle.model.Transaction;
import co.nativia.passerelle.model.Transition;
import co.nativia.passerelle.request.ApiRequest;
import co.nativia.passerelle.request.IdempotencyKeys;
import co.nativia.passerelle.request.RefundRequest;
import co.nativia.passerelle.request.RequestFactory;
import co.nativia.passerelle.request.Retrier;
import co.nativia.passerelle.request.Sleeper;
import co.nativia.passerelle.request.TransactionRequest;
import co.nativia.passerelle.response.ResponseDecoder;
import co.nativia.passerelle.util.JsonException;
import co.nativia.passerelle.util.Preconditions;
import co.nativia.passerelle.util.Urls;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.function.Function;

/**
 * The Passerelle client: one method per call of the API, typed answers, typed errors and a
 * configurable retry policy.
 *
 * <p>Build it once with your server URL and its secret key, share it: every method is safe to call
 * from several threads, and the JDK HTTP client underneath reuses its connections. This client is
 * for your backend only: the secret key must never reach a browser, an app or a customer page. Use
 * {@link #getCheckout(String)} from your backend to read what a page may show.
 *
 * <pre>{@code
 * Passerelle passerelle = new Passerelle("https://pay.myshop.cm", System.getenv("PASSERELLE_API_KEY"));
 *
 * Transaction payment = passerelle.createPayment(
 *         TransactionRequest.builder(15000, "XAF", "+237670000000")
 *                 .reference("CMD-1042")
 *                 .idempotencyKey("CMD-1042-1")
 *                 .build());
 * }</pre>
 *
 * <p>Every call throws {@link ApiException} when Passerelle, or something in front of it, refused
 * the call, and {@link NetworkException} when no answer came back. Both extend
 * {@link PasserelleException} and carry the idempotency key the call was sent with. When a call
 * failed on the network, send the same request and the same key again: nothing is paid twice.
 * Both expose {@code category()} and {@code retryable()}: an {@link ApiException} is grouped by
 * its status and type into authentication, validation, operator, server and friends, and a
 * {@link NetworkException} is always {@link co.nativia.passerelle.error.ErrorCategory#NETWORK}.
 * Each category carries its {@link co.nativia.passerelle.error.ErrorCategory#retryable()} advice.
 *
 * <p>The client makes one idempotency key per call that creates something when you do not give one.
 * When such a call fails on the network, the key on the exception rebuilds the request:
 * {@code request.withIdempotencyKey(error.idempotencyKey())}.
 */
public final class Passerelle {

    private static final int DEFAULT_LIMIT = 20;
    private static final int MAX_LIMIT = 100;

    private final PasserelleConfig config;
    private final RequestFactory requests;
    private final Transport transport;
    private final Retrier retrier;
    private final PasserelleLogger logger;

    /**
     * Makes a client with its default configuration: five seconds to connect, thirty for a whole
     * call, no retry and no log.
     *
     * @param url    your Passerelle server, e.g. {@code https://pay.myshop.cm}
     * @param apiKey its secret key
     * @throws IllegalArgumentException when the URL is not an http(s) URL or the key is blank
     */
    public Passerelle(String url, String apiKey) {
        this(PasserelleConfig.builder(url, apiKey).build());
    }

    /**
     * Makes a client with the given configuration, sending calls with the JDK's HTTP client.
     *
     * @param config where the server is, the key, the timeouts, the retry policy and the logger
     */
    public Passerelle(PasserelleConfig config) {
        this(Preconditions.requireNonNull(config, "config"), defaultTransport(config));
    }

    /**
     * Makes a client that sends its calls through the transport you give it: your own HTTP stack,
     * or a fake one in a test.
     *
     * @param config    where the server is, the key, the timeouts, the retry policy and the logger
     * @param transport what sends the HTTP requests
     */
    public Passerelle(PasserelleConfig config, Transport transport) {
        this(Preconditions.requireNonNull(config, "config"),
                Preconditions.requireNonNull(transport, "transport"),
                new Random(),
                Sleeper.REAL);
    }

    Passerelle(PasserelleConfig config, Transport transport, Random random, Sleeper sleeper) {
        this.config = Preconditions.requireNonNull(config, "config");
        this.transport = Preconditions.requireNonNull(transport, "transport");
        this.requests = new RequestFactory(config);
        this.retrier = new Retrier(config.retryPolicy(), random, sleeper);
        this.logger = config.logger();
    }

    private static Transport defaultTransport(PasserelleConfig config) {
        return new JdkHttpTransport(config.connectTimeout());
    }

    /**
     * Returns the configuration this client was built with.
     *
     * @return the configuration this client was built with
     */
    public PasserelleConfig config() {
        return config;
    }

    // ------------------------------------------------------------------------------ payments

    /**
     * Asks a customer to pay, with everything optional left at its default.
     *
     * @param amount   the amount in the currency's minor unit, at least 1
     * @param currency a three-letter ISO 4217 code in capitals, e.g. {@code XAF}
     * @param phone    the customer's phone number, in international format
     * @return the payment, usually {@code pending} until the customer confirms on their phone
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public Transaction createPayment(long amount, String currency, String phone) throws PasserelleException {
        return createPayment(TransactionRequest.builder(amount, currency, phone).build());
    }

    /**
     * Asks a customer to pay.
     *
     * <p>Usually answers {@code pending}: the customer confirms on their phone, then a webhook tells
     * you the final status. If the operator's answer was lost, the payment is created with
     * {@code operator_reference} empty and Passerelle asks the operator about it; when the operator
     * cannot confirm, the payment becomes {@code unconfirmed} at its deadline. Do not deliver and
     * do not cancel then: wait for the final webhook. A {@code 502 operator_error} means the
     * operator was never reached and nothing was created.
     *
     * <p>Send the same request and the same idempotency key again to retry safely: the first
     * payment comes back, with {@code 200}. When no key is set on the request, the client makes a
     * random one for this call; a failure carries it on the exception.
     *
     * @param request what to charge
     * @return the payment
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public Transaction createPayment(TransactionRequest request) throws PasserelleException {
        Preconditions.requireNonNull(request, "request");
        ApiRequest call = new ApiRequest(
                HttpMethod.POST,
                "/v1/payments",
                null,
                request.toFields(),
                request.idempotencyKey().orElseGet(IdempotencyKeys::random));
        return call(call, true, ResponseDecoder::transaction);
    }

    /**
     * Lists recent payments, most recent first.
     *
     * @return up to 20 payments
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public List<Transaction> listPayments() throws PasserelleException {
        return listPayments(DEFAULT_LIMIT);
    }

    /**
     * Lists recent payments, most recent first.
     *
     * @param limit how many to ask for, from 1 to 100
     * @return the payments, most recent first
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public List<Transaction> listPayments(int limit) throws PasserelleException {
        return call(get("/v1/payments", limitQuery(limit)), true, ResponseDecoder::transactions);
    }

    /**
     * Reads a payment.
     *
     * @param id the payment id
     * @return the payment, as it is now
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public Transaction getPayment(String id) throws PasserelleException {
        return call(get("/v1/payments/" + segment(id), null), true, ResponseDecoder::transaction);
    }

    /**
     * Asks the operator for the latest status of a payment now, instead of waiting for the next
     * scheduled check.
     *
     * @param id the payment id
     * @return the payment, refreshed
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public Transaction refreshPayment(String id) throws PasserelleException {
        return call(post("/v1/payments/" + segment(id) + "/refresh", null, null), true, ResponseDecoder::transaction);
    }

    /**
     * The history of a payment: every status change, oldest first.
     *
     * @param id the payment id
     * @return the transitions
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public List<Transition> listPaymentTransitions(String id) throws PasserelleException {
        return call(get("/v1/payments/" + segment(id) + "/transitions", null), true, ResponseDecoder::transitions);
    }

    // ------------------------------------------------------------------------------- payouts

    /**
     * Sends money to a phone number, with everything optional left at its default.
     *
     * @param amount   the amount in the currency's minor unit, at least 1
     * @param currency a three-letter ISO 4217 code in capitals, e.g. {@code XAF}
     * @param phone    the recipient's phone number, in international format
     * @return the payout
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public Transaction createPayout(long amount, String currency, String phone) throws PasserelleException {
        return createPayout(TransactionRequest.builder(amount, currency, phone).build());
    }

    /**
     * Sends money to a phone number.
     *
     * <p>The same idempotency rules as {@link #createPayment(TransactionRequest)} apply: trying
     * again with the same key never sends the money twice.
     *
     * @param request what to send and to whom
     * @return the payout
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public Transaction createPayout(TransactionRequest request) throws PasserelleException {
        Preconditions.requireNonNull(request, "request");
        ApiRequest call = new ApiRequest(
                HttpMethod.POST,
                "/v1/payouts",
                null,
                request.toFields(),
                request.idempotencyKey().orElseGet(IdempotencyKeys::random));
        return call(call, true, ResponseDecoder::transaction);
    }

    /**
     * Lists recent payouts, most recent first.
     *
     * @return up to 20 payouts
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public List<Transaction> listPayouts() throws PasserelleException {
        return listPayouts(DEFAULT_LIMIT);
    }

    /**
     * Lists recent payouts, most recent first.
     *
     * @param limit how many to ask for, from 1 to 100
     * @return the payouts, most recent first
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public List<Transaction> listPayouts(int limit) throws PasserelleException {
        return call(get("/v1/payouts", limitQuery(limit)), true, ResponseDecoder::transactions);
    }

    /**
     * Reads a payout.
     *
     * @param id the payout id
     * @return the payout, as it is now
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public Transaction getPayout(String id) throws PasserelleException {
        return call(get("/v1/payouts/" + segment(id), null), true, ResponseDecoder::transaction);
    }

    /**
     * Asks the operator for the latest status of a payout now.
     *
     * @param id the payout id
     * @return the payout, refreshed
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public Transaction refreshPayout(String id) throws PasserelleException {
        return call(post("/v1/payouts/" + segment(id) + "/refresh", null, null), true, ResponseDecoder::transaction);
    }

    /**
     * The history of a payout: every status change, oldest first.
     *
     * @param id the payout id
     * @return the transitions
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public List<Transition> listPayoutTransitions(String id) throws PasserelleException {
        return call(get("/v1/payouts/" + segment(id) + "/transitions", null), true, ResponseDecoder::transitions);
    }

    // ------------------------------------------------------------------------------- refunds

    /**
     * Refunds everything that is left of a succeeded payment.
     *
     * @param paymentId the payment to refund
     * @return the refund
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public Transaction createRefund(String paymentId) throws PasserelleException {
        return createRefund(paymentId, RefundRequest.builder().build());
    }

    /**
     * Refunds a succeeded payment, in full or in part.
     *
     * <p>The amount is reserved on the payment before the operator is called, so refunds can never
     * add up to more than was paid. Without an amount, what is left is refunded.
     *
     * @param paymentId the payment to refund
     * @param request   the amount, reason, metadata and idempotency key; an empty request refunds
     *                  everything
     * @return the refund
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public Transaction createRefund(String paymentId, RefundRequest request) throws PasserelleException {
        Preconditions.requireNonNull(request, "request");
        ApiRequest call = new ApiRequest(
                HttpMethod.POST,
                "/v1/payments/" + segment(paymentId) + "/refunds",
                null,
                request.toFields(),
                request.idempotencyKey().orElseGet(IdempotencyKeys::random));
        return call(call, true, ResponseDecoder::transaction);
    }

    /**
     * Lists the refunds of a payment, newest first.
     *
     * @param paymentId the payment
     * @return the refunds
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public List<Transaction> listPaymentRefunds(String paymentId) throws PasserelleException {
        return call(get("/v1/payments/" + segment(paymentId) + "/refunds", null), true, ResponseDecoder::transactions);
    }

    /**
     * Lists recent refunds, most recent first.
     *
     * @return up to 20 refunds
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public List<Transaction> listRefunds() throws PasserelleException {
        return listRefunds(DEFAULT_LIMIT);
    }

    /**
     * Lists recent refunds, most recent first.
     *
     * @param limit how many to ask for, from 1 to 100
     * @return the refunds, most recent first
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public List<Transaction> listRefunds(int limit) throws PasserelleException {
        return call(get("/v1/refunds", limitQuery(limit)), true, ResponseDecoder::transactions);
    }

    /**
     * Reads a refund.
     *
     * @param id the refund id
     * @return the refund, as it is now
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public Transaction getRefund(String id) throws PasserelleException {
        return call(get("/v1/refunds/" + segment(id), null), true, ResponseDecoder::transaction);
    }

    /**
     * Asks the operator for the latest status of a refund now.
     *
     * @param id the refund id
     * @return the refund, refreshed
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public Transaction refreshRefund(String id) throws PasserelleException {
        return call(post("/v1/refunds/" + segment(id) + "/refresh", null, null), true, ResponseDecoder::transaction);
    }

    /**
     * The history of a refund: every status change, oldest first.
     *
     * @param id the refund id
     * @return the transitions
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public List<Transition> listRefundTransitions(String id) throws PasserelleException {
        return call(get("/v1/refunds/" + segment(id) + "/transitions", null), true, ResponseDecoder::transitions);
    }

    // ----------------------------------------------------------------------------- operators

    /**
     * Lists the operators this Passerelle server can reach, with the currencies, payouts and
     * refunds it is set up for.
     *
     * @return the configured operators
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public List<ConfiguredOperator> listOperators() throws PasserelleException {
        return call(get("/v1/operators", null), true, ResponseDecoder::operators);
    }

    // ------------------------------------------------------------------------------ checkout

    /**
     * Reads what a customer page may show of a payment: the amount, the status, a masked phone
     * number. No secret key is sent: this is the call a page can make through your backend.
     *
     * @param id the payment id
     * @return the public view of the payment
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public Checkout getCheckout(String id) throws PasserelleException {
        return call(get("/v1/checkout/" + segment(id), null), false, ResponseDecoder::checkout);
    }

    // ----------------------------------------------------------------------------- simulator

    /**
     * Lists the simulator scenarios (development only). The last four digits of the customer's
     * number pick one, like test card numbers.
     *
     * @return the scenarios
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public List<Scenario> listScenarios() throws PasserelleException {
        return call(get("/v1/simulator/scenarios", null), true, ResponseDecoder::scenarios);
    }

    /**
     * Approves a pending simulated transaction, as the customer would on their phone (development
     * only).
     *
     * @param id the simulated transaction id
     * @return the transaction
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public Transaction approveSimulated(String id) throws PasserelleException {
        return call(post("/v1/simulator/transactions/" + segment(id) + "/approve", null, null),
                true, ResponseDecoder::transaction);
    }

    /**
     * Declines a pending simulated transaction, as the customer would on their phone (development
     * only).
     *
     * @param id the simulated transaction id
     * @return the transaction
     * @throws ApiException     when Passerelle, or something in front of it, refused the call
     * @throws NetworkException when no answer came back
     */
    public Transaction declineSimulated(String id) throws PasserelleException {
        return call(post("/v1/simulator/transactions/" + segment(id) + "/decline", null, null),
                true, ResponseDecoder::transaction);
    }

    // ------------------------------------------------------------------------------- health

    /**
     * Checks that the server is up. No secret key is sent. Returns normally when the server
     * answered 200 with its JSON health document; throws otherwise.
     *
     * @throws ApiException     when the server did not answer 200, or answered something else
     * @throws NetworkException when no answer came back
     */
    public void health() throws PasserelleException {
        call(get("/health", null), false, body -> Boolean.TRUE);
    }

    // ------------------------------------------------------------------------------- wire

    private ApiRequest get(String path, Map<String, Object> query) {
        return new ApiRequest(HttpMethod.GET, path, query, null, null);
    }

    private ApiRequest post(String path, Map<String, Object> body, String idempotencyKey) {
        return new ApiRequest(HttpMethod.POST, path, null, body, idempotencyKey);
    }

    private static Map<String, Object> limitQuery(int limit) {
        Preconditions.requireAtLeast(limit, 1, "limit");
        if (limit > MAX_LIMIT) {
            throw new IllegalArgumentException("limit must be between 1 and " + MAX_LIMIT + ", got " + limit);
        }
        Map<String, Object> query = new LinkedHashMap<>();
        query.put("limit", limit);
        return query;
    }

    private static String segment(String id) {
        return Urls.encodePathSegment(Preconditions.requireNonBlank(id, "id"));
    }

    /**
     * Sends a call and decodes its answer, logging what a caller needs to follow it without ever
     * writing the secret key or the body.
     */
    private <T> T call(ApiRequest request, boolean authenticated, Function<Map<String, Object>, T> decoder)
            throws PasserelleException {
        Map<String, Object> body = call(request, authenticated);
        try {
            return decoder.apply(body);
        } catch (JsonException invalid) {
            if (logger.isEnabled(LogLevel.ERROR)) {
                logger.log(LogEvent.builder(LogLevel.ERROR, "passerelle could not read the answer")
                        .with("event", "invalid_response")
                        .with("method", request.method().name())
                        .with("path", request.path())
                        .error(invalid)
                        .build());
            }
            throw invalid;
        }
    }

    private Map<String, Object> call(ApiRequest request, boolean authenticated) throws PasserelleException {
        HttpRequest http = authenticated ? requests.build(request) : requests.buildPublic(request);
        logRequest(request, http, authenticated);
        long started = System.nanoTime();
        HttpResponse response;
        try {
            response = retrier.send(transport, http, request.idempotencyKey());
        } catch (NetworkException unreachable) {
            logNetworkFailure(request, unreachable, elapsedMillis(started));
            throw unreachable;
        }
        long durationMs = elapsedMillis(started);
        String requestLine = request.method().name() + " " + config.baseUrl() + request.path();
        try {
            Map<String, Object> data = ResponseDecoder.object(response, requestLine, request.idempotencyKey());
            if (logger.isEnabled(LogLevel.INFO)) {
                logger.log(LogEvent.builder(LogLevel.INFO, "passerelle response")
                        .with("event", "response")
                        .with("method", request.method().name())
                        .with("path", request.path())
                        .with("status", response.status())
                        .with("duration_ms", durationMs)
                        .with("response_bytes", response.body().length)
                        .with("replayed", isReplayed(response))
                        .with("idempotency_key", request.idempotencyKey())
                        .build());
            }
            return data;
        } catch (ApiException refused) {
            if (logger.isEnabled(LogLevel.WARN)) {
                logger.log(LogEvent.builder(LogLevel.WARN, "passerelle api error")
                        .with("event", "api_error")
                        .with("method", request.method().name())
                        .with("path", request.path())
                        .with("status", refused.status())
                        .with("error_type", refused.typeId())
                        .with("error_category", refused.category().name())
                        .with("param", refused.param().orElse(null))
                        .with("duration_ms", durationMs)
                        .with("response_bytes", response.body().length)
                        .with("idempotency_key", request.idempotencyKey())
                        .error(refused)
                        .build());
            }
            throw refused;
        }
    }

    private void logRequest(ApiRequest request, HttpRequest http, boolean authenticated) {
        if (!logger.isEnabled(LogLevel.DEBUG)) {
            return;
        }
        byte[] body = http.body();
        logger.log(LogEvent.builder(LogLevel.DEBUG, "passerelle request")
                .with("event", "request")
                .with("method", request.method().name())
                .with("path", request.path())
                .with("authenticated", authenticated)
                .with("idempotency_key", request.idempotencyKey())
                .with("headers", Redactor.headers(http.headers()))
                .with("body_bytes", body == null ? 0 : body.length)
                .with("timeout_ms", http.timeout().toMillis())
                .build());
    }

    private void logNetworkFailure(ApiRequest request, NetworkException failure, long durationMs) {
        if (!logger.isEnabled(LogLevel.WARN)) {
            return;
        }
        logger.log(LogEvent.builder(LogLevel.WARN, "passerelle network error")
                .with("event", "network_error")
                .with("method", request.method().name())
                .with("path", request.path())
                .with("duration_ms", durationMs)
                .with("idempotency_key", failure.idempotencyKey())
                .error(failure)
                .build());
    }

    private static boolean isReplayed(HttpResponse response) {
        Optional<String> header = response.header("Idempotent-Replayed");
        return header.isPresent() && "true".equalsIgnoreCase(header.get());
    }

    private static long elapsedMillis(long startedNanos) {
        return Duration.ofNanos(System.nanoTime() - startedNanos).toMillis();
    }
}
