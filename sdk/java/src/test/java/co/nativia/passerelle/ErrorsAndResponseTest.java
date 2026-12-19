package co.nativia.passerelle;

import co.nativia.passerelle.error.ApiException;
import co.nativia.passerelle.error.ErrorCategory;
import co.nativia.passerelle.error.ErrorType;
import co.nativia.passerelle.error.NetworkException;
import co.nativia.passerelle.error.PasserelleException;
import co.nativia.passerelle.error.SignatureException;
import co.nativia.passerelle.model.Checkout;
import co.nativia.passerelle.model.ConfiguredOperator;
import co.nativia.passerelle.model.Scenario;
import co.nativia.passerelle.model.Transaction;
import co.nativia.passerelle.model.Transition;
import co.nativia.passerelle.response.ResponseDecoder;
import co.nativia.passerelle.util.Json;
import co.nativia.passerelle.util.JsonException;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ErrorsAndResponseTest {

    private static final String LINE = "POST https://pay.example/v1/payments";

    @Test
    void readsAnErrorTypeAsTheApiNamesIt() {
        for (ErrorType type : ErrorType.values()) {
            assertEquals(Optional.of(type), ErrorType.parse(type.id()));
            assertNotNull(type.id());
        }
        assertEquals(Optional.empty(), ErrorType.parse(null));
        assertEquals(Optional.empty(), ErrorType.parse("unknown"));
        assertEquals(Optional.empty(), ErrorType.parse(""));
        assertEquals("invalid_request", ErrorType.INVALID_REQUEST.id());
        assertEquals("authentication_error", ErrorType.AUTHENTICATION_ERROR.id());
        assertEquals("not_found", ErrorType.NOT_FOUND.id());
        assertEquals("idempotency_conflict", ErrorType.IDEMPOTENCY_CONFLICT.id());
        assertEquals("operator_not_supported", ErrorType.OPERATOR_NOT_SUPPORTED.id());
        assertEquals("operator_error", ErrorType.OPERATOR_ERROR.id());
    }

    @Test
    void classifiesAnErrorByTheTypeTheApiNamed() {
        assertEquals(ErrorCategory.AUTHENTICATION, ErrorCategory.classify(400, ErrorType.AUTHENTICATION_ERROR));
        assertEquals(ErrorCategory.VALIDATION, ErrorCategory.classify(400, ErrorType.INVALID_REQUEST));
        assertEquals(ErrorCategory.VALIDATION, ErrorCategory.classify(400, ErrorType.OPERATOR_NOT_SUPPORTED));
        assertEquals(ErrorCategory.NOT_FOUND, ErrorCategory.classify(500, ErrorType.NOT_FOUND));
        assertEquals(ErrorCategory.CONFLICT, ErrorCategory.classify(500, ErrorType.IDEMPOTENCY_CONFLICT));
        assertEquals(ErrorCategory.OPERATOR, ErrorCategory.classify(400, ErrorType.OPERATOR_ERROR));
    }

    @Test
    void classifiesAnErrorByItsStatusWhenThereIsNoType() {
        assertEquals(ErrorCategory.AUTHENTICATION, ErrorCategory.classify(401, null));
        assertEquals(ErrorCategory.AUTHENTICATION, ErrorCategory.classify(403, null));
        assertEquals(ErrorCategory.NOT_FOUND, ErrorCategory.classify(404, null));
        assertEquals(ErrorCategory.CONFLICT, ErrorCategory.classify(409, null));
        assertEquals(ErrorCategory.VALIDATION, ErrorCategory.classify(400, null));
        assertEquals(ErrorCategory.VALIDATION, ErrorCategory.classify(422, null));
        assertEquals(ErrorCategory.SERVER, ErrorCategory.classify(429, null));
        assertEquals(ErrorCategory.SERVER, ErrorCategory.classify(500, null));
        assertEquals(ErrorCategory.SERVER, ErrorCategory.classify(599, null));
        assertEquals(ErrorCategory.CLIENT, ErrorCategory.classify(418, null));
        assertEquals(ErrorCategory.CLIENT, ErrorCategory.classify(400 + 99, null));
        assertEquals(ErrorCategory.UNKNOWN, ErrorCategory.classify(200, null));
        assertEquals(ErrorCategory.UNKNOWN, ErrorCategory.classify(300, null));
    }

    @Test
    void everyCategorySaysWhatToDoAndWhetherARetryCanHelp() {
        for (ErrorCategory category : ErrorCategory.values()) {
            assertNotNull(category.advice());
            assertFalse(category.advice().trim().isEmpty());
        }
        assertTrue(ErrorCategory.NETWORK.retryable());
        assertFalse(ErrorCategory.AUTHENTICATION.retryable());
        assertFalse(ErrorCategory.VALIDATION.retryable());
        assertFalse(ErrorCategory.NOT_FOUND.retryable());
        assertFalse(ErrorCategory.CONFLICT.retryable());
        assertTrue(ErrorCategory.OPERATOR.retryable());
        assertTrue(ErrorCategory.SERVER.retryable());
        assertFalse(ErrorCategory.CLIENT.retryable());
        assertFalse(ErrorCategory.UNKNOWN.retryable());
    }

    @Test
    void anApiExceptionCarriesEverythingTheServerSaid() {
        Map<String, Object> body = Fixtures.error("invalid_request", "amount must be positive", "amount");
        ApiException error = new ApiException(
                "amount must be positive", 400, ErrorType.INVALID_REQUEST, "invalid_request", "amount", "key-1", body);
        body.put("after", 1);

        assertEquals("amount must be positive", error.getMessage());
        assertEquals(400, error.status());
        assertEquals(Optional.of(ErrorType.INVALID_REQUEST), error.type());
        assertEquals("invalid_request", error.typeId());
        assertEquals(Optional.of("amount"), error.param());
        assertEquals(ErrorCategory.VALIDATION, error.category());
        assertFalse(error.retryable());
        assertEquals("key-1", error.idempotencyKey());
        assertEquals(1, error.body().size());
        assertFalse(error.body().containsKey("after"));
        assertThrows(UnsupportedOperationException.class, () -> error.body().put("x", 1));
    }

    @Test
    void anApiExceptionToleratesAnAnswerThatDidNotComeFromPasserelle() {
        ApiException badGateway = new ApiException("HTTP 502", 502, null, null, null, "key-1", null);
        assertEquals(Optional.empty(), badGateway.type());
        assertEquals(null, badGateway.typeId());
        assertEquals(Optional.empty(), badGateway.param());
        assertEquals(ErrorCategory.SERVER, badGateway.category());
        assertTrue(badGateway.retryable());
        assertTrue(badGateway.body().isEmpty());

        ApiException newer = new ApiException(
                "new", 409, null, "a_type_this_client_does_not_know", null, null, null);
        assertEquals(Optional.empty(), newer.type());
        assertEquals("a_type_this_client_does_not_know", newer.typeId());
        assertEquals(ErrorCategory.CONFLICT, newer.category());
    }

    @Test
    void aNetworkExceptionAndTheOthersKeepTheirMessageKeyAndCause() {
        Throwable cause = new IllegalStateException("socket closed");
        NetworkException withCause = new NetworkException("the connection was cut", "key-1", cause);
        assertEquals("the connection was cut", withCause.getMessage());
        assertEquals("key-1", withCause.idempotencyKey());
        assertEquals(cause, withCause.getCause());

        NetworkException withoutCause = new NetworkException("timed out", null);
        assertEquals("timed out", withoutCause.getMessage());
        assertEquals(null, withoutCause.idempotencyKey());
        assertEquals(null, withoutCause.getCause());

        PasserelleException plain = new PasserelleException("refused", "key-2");
        assertEquals("refused", plain.getMessage());
        assertEquals("key-2", plain.idempotencyKey());
        assertEquals(null, plain.getCause());

        PasserelleException withFailure = new PasserelleException("refused", "key-3", cause);
        assertEquals(cause, withFailure.getCause());
        assertEquals("key-3", withFailure.idempotencyKey());

        assertEquals("too old", new SignatureException("too old").getMessage());
    }

    @Test
    void aNetworkFailureReportsItsCategoryAndThatARetryCanHelp() {
        NetworkException failure = new NetworkException("timed out", "key-1");
        NetworkException withCause = new NetworkException("timed out", null, new java.io.IOException("cut"));

        assertEquals(ErrorCategory.NETWORK, failure.category());
        assertTrue(failure.retryable());
        assertEquals(ErrorCategory.NETWORK.advice(), failure.category().advice());
        assertTrue(failure.category().retryable());
        assertEquals("key-1", failure.idempotencyKey());
        assertEquals(ErrorCategory.NETWORK, withCause.category());
        assertTrue(withCause.retryable());
    }

    @Test
    void readsAnObjectAnswerAndChecksItsStatus() throws Exception {
        Map<String, Object> answer = ResponseDecoder.object(Fixtures.json(200, Fixtures.payment()), LINE, null);
        assertEquals("pay_1", answer.get("id"));
        Map<String, Object> created = ResponseDecoder.object(Fixtures.json(201, Fixtures.payment()), LINE, null);
        assertEquals(15000L, created.get("amount"));
        assertEquals(Map.of("ok", true), ResponseDecoder.object(Fixtures.json(200, "{\"ok\":true}"), LINE, null));
    }

    @Test
    void turnsAnErrorAnswerIntoAnApiException() {
        ApiException refused = assertThrows(ApiException.class, () -> ResponseDecoder.object(
                Fixtures.errorAnswer(400, "invalid_request", "amount must be positive", "amount"), LINE, "key-1"));

        assertEquals(400, refused.status());
        assertEquals(Optional.of(ErrorType.INVALID_REQUEST), refused.type());
        assertEquals("invalid_request", refused.typeId());
        assertEquals(Optional.of("amount"), refused.param());
        assertEquals("amount must be positive", refused.getMessage());
        assertEquals("key-1", refused.idempotencyKey());
        assertEquals(ErrorCategory.VALIDATION, refused.category());
        assertEquals("invalid_request", Json.str(refused.body(), "type"));
    }

    @Test
    void turnsARefusalFromAProxyIntoAnApiExceptionWithoutAType() {
        ApiException proxy = assertThrows(ApiException.class, () -> ResponseDecoder.object(
                Fixtures.json(502, "<html>Bad gateway</html>"), LINE, "key-1"));

        assertEquals(502, proxy.status());
        assertEquals(Optional.empty(), proxy.type());
        assertEquals(null, proxy.typeId());
        assertEquals(Optional.empty(), proxy.param());
        assertEquals(ErrorCategory.SERVER, proxy.category());
        assertTrue(proxy.retryable());
        assertTrue(proxy.body().isEmpty());
        assertEquals(LINE + ": HTTP 502, not an answer from Passerelle", proxy.getMessage());
    }

    @Test
    void readsAnErrorBodyThatHasNoTypeOrNoMessage() {
        ApiException noMessage = assertThrows(ApiException.class,
                () -> ResponseDecoder.object(Fixtures.json(500, "{\"error\":{}}"), LINE, null));
        assertEquals(ErrorCategory.SERVER, noMessage.category());
        assertEquals(Optional.empty(), noMessage.type());
        assertEquals(LINE + ": HTTP 500, not an answer from Passerelle", noMessage.getMessage());

        ApiException notAnObject = assertThrows(ApiException.class,
                () -> ResponseDecoder.object(Fixtures.json(500, "{\"error\":\"text\"}"), LINE, null));
        assertEquals(Optional.empty(), notAnObject.type());
        assertEquals(ErrorCategory.SERVER, notAnObject.category());

        ApiException empty = assertThrows(ApiException.class,
                () -> ResponseDecoder.object(Fixtures.json(500, ""), LINE, null));
        assertEquals(Optional.empty(), empty.type());
        assertTrue(empty.body().isEmpty());

        ApiException unknownType = assertThrows(ApiException.class, () -> ResponseDecoder.object(
                Fixtures.errorAnswer(409, "a_new_type", "conflict", null), LINE, null));
        assertEquals(Optional.empty(), unknownType.type());
        assertEquals("a_new_type", unknownType.typeId());
        assertEquals(ErrorCategory.CONFLICT, unknownType.category());

        ApiException unauthorized = assertThrows(ApiException.class, () -> ResponseDecoder.object(
                Fixtures.errorAnswer(401, "authentication_error", "wrong key", null), LINE, null));
        assertEquals(ErrorCategory.AUTHENTICATION, unauthorized.category());
    }

    @Test
    void a2xxAnswerThatIsNotAJsonObjectIsAnApiException() {
        ApiException notJson = assertThrows(ApiException.class,
                () -> ResponseDecoder.object(Fixtures.json(200, "not json"), LINE, null));
        assertEquals(200, notJson.status());
        assertEquals(Optional.empty(), notJson.type());
        assertEquals(ErrorCategory.UNKNOWN, notJson.category());

        ApiException anArray = assertThrows(ApiException.class,
                () -> ResponseDecoder.object(Fixtures.json(200, "[]"), LINE, null));
        assertEquals(200, anArray.status());

        ApiException empty = assertThrows(ApiException.class,
                () -> ResponseDecoder.object(Fixtures.json(204, ""), LINE, null));
        assertEquals(204, empty.status());

        ApiException blank = assertThrows(ApiException.class,
                () -> ResponseDecoder.object(Fixtures.json(200, "   "), LINE, null));
        assertEquals(200, blank.status());
    }

    @Test
    void refusesToReadANullAnswer() {
        assertThrows(IllegalArgumentException.class, () -> ResponseDecoder.object(null, LINE, null));
    }

    @Test
    void readsTheTypedObjectsOfEveryAnswer() {
        Transaction transaction = ResponseDecoder.transaction(Fixtures.payment());
        assertEquals("pay_1", transaction.id());

        List<Transaction> transactions = ResponseDecoder.transactions(Fixtures.list(Fixtures.payment(), Fixtures.payment()));
        assertEquals(2, transactions.size());
        assertEquals("pay_1", transactions.get(0).id());
        assertThrows(UnsupportedOperationException.class, () -> transactions.add(transaction));

        List<Transition> transitions = ResponseDecoder.transitions(Fixtures.list(Fixtures.transition()));
        assertEquals(1, transitions.size());
        assertEquals("tr_1", transitions.get(0).id());

        List<ConfiguredOperator> operators = ResponseDecoder.operators(Fixtures.list(Fixtures.operator()));
        assertEquals(1, operators.size());
        assertEquals("mtn_momo", operators.get(0).operator().id());

        List<Scenario> scenarios = ResponseDecoder.scenarios(Fixtures.list(Fixtures.scenario()));
        assertEquals(1, scenarios.size());
        assertEquals("0001", scenarios.get(0).suffix());

        Checkout checkout = ResponseDecoder.checkout(Fixtures.checkout());
        assertEquals("pay_1", checkout.id());
    }

    @Test
    void refusesAListAnswerThatHasNoUsableData() {
        assertThrows(JsonException.class, () -> ResponseDecoder.transactions(Map.of("object", "list")));
        assertThrows(JsonException.class, () -> ResponseDecoder.transactions(Json.parseObject("{\"data\":\"x\"}")));
        assertThrows(JsonException.class, () -> ResponseDecoder.transactions(Fixtures.listOf("not an object")));
        assertThrows(JsonException.class, () -> ResponseDecoder.transitions(Fixtures.listOf(1L)));
        assertThrows(JsonException.class, () -> ResponseDecoder.operators(Fixtures.listOf("x")));
        assertThrows(JsonException.class, () -> ResponseDecoder.scenarios(Fixtures.listOf("x")));

        assertThrows(IllegalArgumentException.class, () -> ResponseDecoder.transactions(null));
        assertThrows(IllegalArgumentException.class, () -> ResponseDecoder.transitions(null));
        assertThrows(IllegalArgumentException.class, () -> ResponseDecoder.operators(null));
        assertThrows(IllegalArgumentException.class, () -> ResponseDecoder.scenarios(null));
        assertThrows(IllegalArgumentException.class, () -> ResponseDecoder.transaction(null));
        assertThrows(IllegalArgumentException.class, () -> ResponseDecoder.checkout(null));
    }

    @Test
    void decodesAListThatIsEmpty() {
        Map<String, Object> empty = new LinkedHashMap<>();
        empty.put("object", "list");
        empty.put("data", new ArrayList<>());
        assertTrue(ResponseDecoder.transactions(empty).isEmpty());
        assertTrue(ResponseDecoder.transitions(empty).isEmpty());
        assertTrue(ResponseDecoder.operators(empty).isEmpty());
        assertTrue(ResponseDecoder.scenarios(empty).isEmpty());
    }
}
