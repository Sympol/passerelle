package co.nativia.passerelle;

import co.nativia.passerelle.http.HttpMethod;
import co.nativia.passerelle.model.Operator;
import co.nativia.passerelle.request.ApiRequest;
import co.nativia.passerelle.request.IdempotencyKeys;
import co.nativia.passerelle.request.RefundRequest;
import co.nativia.passerelle.request.TransactionRequest;
import co.nativia.passerelle.util.Json;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalLong;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RequestObjectTest {

    @Test
    void anApiRequestCopiesItsQueryAndBodyAndAnswersForItself() {
        Map<String, Object> query = new LinkedHashMap<>();
        query.put("limit", 20);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("amount", 500);
        ApiRequest request = new ApiRequest(HttpMethod.POST, "/v1/payments", query, body, "key-1");

        query.put("after", "x");
        body.put("after", "x");

        assertEquals(HttpMethod.POST, request.method());
        assertEquals("/v1/payments", request.path());
        assertEquals(Map.of("limit", 20), request.query());
        assertEquals(Map.of("amount", 500), request.body());
        assertEquals("key-1", request.idempotencyKey());
        assertThrows(UnsupportedOperationException.class, () -> request.query().put("x", 1));
        assertThrows(UnsupportedOperationException.class, () -> request.body().put("x", 1));

        ApiRequest without = new ApiRequest(HttpMethod.GET, "/health", null, null, null);
        assertTrue(without.query().isEmpty());
        assertNull(without.body());
        assertNull(without.idempotencyKey());
    }

    @Test
    void anApiRequestRefusesAPathOrAKeyItCannotSend() {
        assertThrows(IllegalArgumentException.class, () -> new ApiRequest(null, "/v1", null, null, null));
        assertThrows(IllegalArgumentException.class, () -> new ApiRequest(HttpMethod.GET, null, null, null, null));
        assertThrows(IllegalArgumentException.class, () -> new ApiRequest(HttpMethod.GET, "  ", null, null, null));
        assertThrows(IllegalArgumentException.class, () -> new ApiRequest(HttpMethod.GET, "v1/payments", null, null, null));
        assertThrows(IllegalArgumentException.class, () -> new ApiRequest(HttpMethod.GET, "/v1", null, null, "bad\nkey"));
        assertThrows(IllegalArgumentException.class, () -> new ApiRequest(HttpMethod.GET, "/v1", null, null, ""));
    }

    @Test
    void fieldsGivesAFreshMutableMapToBuildABody() {
        Map<String, Object> fields = ApiRequest.fields();
        fields.put("amount", 10);
        assertEquals(10, fields.get("amount"));
        assertTrue(ApiRequest.fields().isEmpty());
    }

    @Test
    void checksWhatAnIdempotencyKeyMayBe() {
        assertFalse(IdempotencyKeys.isValid(null));
        assertFalse(IdempotencyKeys.isValid(""));
        assertFalse(IdempotencyKeys.isValid(repeat('a', 256)));
        assertFalse(IdempotencyKeys.isValid("a\nb"));
        assertFalse(IdempotencyKeys.isValid("a\tb"));
        assertFalse(IdempotencyKeys.isValid("clé"));
        assertTrue(IdempotencyKeys.isValid("a"));
        assertTrue(IdempotencyKeys.isValid(repeat('a', 255)));
        assertTrue(IdempotencyKeys.isValid("a b~!"));
        assertEquals("key-1", IdempotencyKeys.validate("key-1"));
        assertThrows(IllegalArgumentException.class, () -> IdempotencyKeys.validate("bad\nkey"));
    }

    @Test
    void makesRandomKeysThatAreLongEnoughAndDifferent() {
        List<String> keys = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            String key = IdempotencyKeys.random();
            assertTrue(key.matches("[0-9a-f]{32}"), key);
            assertTrue(IdempotencyKeys.isValid(key));
            assertNotNull(key);
            keys.add(key);
        }
        assertEquals(20, keys.stream().distinct().count());
    }

    @Test
    void aTransactionRequestHoldsEverythingAPaymentOrPayoutNeeds() {
        Map<String, String> metadata = new LinkedHashMap<>();
        metadata.put("cart", "7é");
        TransactionRequest request = TransactionRequest.builder(15000, "XAF", "+237670000000")
                .operator(Operator.MTN_MOMO)
                .reference("CMD-1042")
                .description("Order 1042")
                .metadata(metadata)
                .idempotencyKey("key-1")
                .build();

        metadata.put("after", "x");

        assertEquals(15000, request.amount());
        assertEquals("XAF", request.currency());
        assertEquals("+237670000000", request.phone());
        assertEquals(Optional.of(Operator.MTN_MOMO), request.operator());
        assertEquals(Optional.of("CMD-1042"), request.reference());
        assertEquals(Optional.of("Order 1042"), request.description());
        assertEquals(Map.of("cart", "7é"), request.metadata());
        assertEquals(Optional.of("key-1"), request.idempotencyKey());
        assertThrows(UnsupportedOperationException.class, () -> request.metadata().put("x", "y"));

        Map<String, Object> fields = request.toFields();
        assertEquals(List.of("amount", "currency", "phone", "operator", "reference", "description", "metadata"),
                new ArrayList<>(fields.keySet()));
        assertEquals("mtn_momo", fields.get("operator"));
        assertEquals(Map.of("cart", "7é"), fields.get("metadata"));
        fields.put("after", 1);
        assertFalse(request.toFields().containsKey("after"));
    }

    @Test
    void aTransactionRequestWithoutOptionalFieldsLeavesThemOutOfTheBody() {
        TransactionRequest request = TransactionRequest.builder(500, "XOF", "+221770000000").build();

        assertTrue(request.operator().isEmpty());
        assertTrue(request.reference().isEmpty());
        assertTrue(request.description().isEmpty());
        assertTrue(request.metadata().isEmpty());
        assertTrue(request.idempotencyKey().isEmpty());
        assertEquals(List.of("amount", "currency", "phone"), new ArrayList<>(request.toFields().keySet()));

        TransactionRequest cleared = request.toBuilder()
                .operator(Operator.WAVE)
                .reference("R")
                .description("D")
                .metadata(Collections.singletonMap("k", "v"))
                .idempotencyKey("key-1")
                .build()
                .toBuilder()
                .operator(null)
                .reference(null)
                .description(null)
                .metadata(Collections.emptyMap())
                .idempotencyKey(null)
                .build();

        assertEquals(request, cleared);
        assertEquals(request.hashCode(), cleared.hashCode());
    }

    @Test
    void aTransactionRequestIsAValueAndCanBeRebuiltWithARetryKey() {
        TransactionRequest request = TransactionRequest.builder(500, "XOF", "+221770000000").idempotencyKey("key-1").build();
        TransactionRequest same = request.toBuilder().build();
        TransactionRequest retry = request.withIdempotencyKey("key-2");

        assertEquals(request, request);
        assertEquals(request, same);
        assertEquals(request.hashCode(), same.hashCode());
        assertEquals(Optional.of("key-2"), retry.idempotencyKey());
        assertEquals(Optional.of("key-1"), request.idempotencyKey());
        assertNotEquals(request, retry);
        assertNotEquals(request, null);
        assertNotEquals(request, "key-1");
        assertNotEquals(request, TransactionRequest.builder(501, "XOF", "+221770000000").build());
        assertNotEquals(request, TransactionRequest.builder(500, "XAF", "+221770000000").build());
        assertNotEquals(request, TransactionRequest.builder(500, "XOF", "+221770000001").build());
        assertNotEquals(request, request.toBuilder().operator(Operator.WAVE).build());
        assertNotEquals(request, request.toBuilder().reference("R").build());
        assertNotEquals(request, request.toBuilder().description("D").build());
        assertNotEquals(request, request.toBuilder().metadata(Map.of("k", "v")).build());
        assertTrue(request.toString().contains("TransactionRequest"));
        assertTrue(request.toString().contains("15000") || request.toString().contains("500"));
    }

    @Test
    void aTransactionRequestChecksWhatWillBeSent() {
        assertThrows(IllegalArgumentException.class, () -> TransactionRequest.builder(0, "XAF", "+237670000000"));
        assertThrows(IllegalArgumentException.class, () -> TransactionRequest.builder(-5, "XAF", "+237670000000"));
        assertThrows(IllegalArgumentException.class, () -> TransactionRequest.builder(5, "xaf", "+237670000000"));
        assertThrows(IllegalArgumentException.class, () -> TransactionRequest.builder(5, "XA", "+237670000000"));
        assertThrows(IllegalArgumentException.class, () -> TransactionRequest.builder(5, "XAFG", "+237670000000"));
        assertThrows(IllegalArgumentException.class, () -> TransactionRequest.builder(5, "X AF", "+237670000000"));
        assertThrows(IllegalArgumentException.class, () -> TransactionRequest.builder(5, null, "+237670000000"));
        assertThrows(IllegalArgumentException.class, () -> TransactionRequest.builder(5, "XAF", null));
        assertThrows(IllegalArgumentException.class, () -> TransactionRequest.builder(5, "XAF", "   "));

        TransactionRequest.Builder builder = TransactionRequest.builder(5, "XAF", "+237670000000");
        assertThrows(IllegalArgumentException.class, () -> builder.reference(" "));
        assertThrows(IllegalArgumentException.class, () -> builder.description(" "));
        assertThrows(IllegalArgumentException.class, () -> builder.metadata(null));
        assertThrows(IllegalArgumentException.class, () -> builder.metadata(Collections.singletonMap(" ", "v")));
        Map<String, String> withNullValue = new HashMap<>();
        withNullValue.put("k", null);
        assertThrows(IllegalArgumentException.class, () -> builder.metadata(withNullValue));
        assertThrows(IllegalArgumentException.class, () -> builder.idempotencyKey("bad\nkey"));
    }

    @Test
    void aRefundRequestCanBeEmptyOrFull() {
        RefundRequest empty = RefundRequest.builder().build();

        assertEquals(OptionalLong.empty(), empty.amount());
        assertTrue(empty.reason().isEmpty());
        assertTrue(empty.metadata().isEmpty());
        assertTrue(empty.idempotencyKey().isEmpty());
        assertTrue(empty.toFields().isEmpty());
        assertEquals("{}", Json.write(empty.toFields()));

        RefundRequest full = RefundRequest.builder()
                .amount(5000)
                .reason("Article returned")
                .metadata(Map.of("ticket", "12"))
                .idempotencyKey("refund-1")
                .build();

        assertEquals(OptionalLong.of(5000), full.amount());
        assertEquals(Optional.of("Article returned"), full.reason());
        assertEquals(Map.of("ticket", "12"), full.metadata());
        assertEquals(Optional.of("refund-1"), full.idempotencyKey());
        Map<String, Object> fields = full.toFields();
        assertEquals(List.of("amount", "reason", "metadata"), new ArrayList<>(fields.keySet()));
        assertEquals(5000L, fields.get("amount"));
        assertThrows(UnsupportedOperationException.class, () -> full.metadata().put("x", "y"));

        RefundRequest cleared = full.toBuilder()
                .reason(null)
                .metadata(Collections.emptyMap())
                .idempotencyKey(null)
                .build();
        assertEquals(5000L, cleared.toFields().get("amount"));
        assertTrue(cleared.reason().isEmpty());
        assertTrue(cleared.metadata().isEmpty());
        assertTrue(cleared.idempotencyKey().isEmpty());
        assertEquals(List.of("amount"), new ArrayList<>(cleared.toFields().keySet()));
    }

    @Test
    void aRefundRequestIsAValueAndCanBeRebuiltWithARetryKey() {
        RefundRequest request = RefundRequest.builder().amount(100).build();
        RefundRequest same = request.toBuilder().build();
        RefundRequest retry = request.withIdempotencyKey("key-2");

        assertEquals(request, request);
        assertEquals(request, same);
        assertEquals(request.hashCode(), same.hashCode());
        assertEquals(Optional.of("key-2"), retry.idempotencyKey());
        assertNotEquals(request, retry);
        assertNotEquals(request, null);
        assertNotEquals(request, "refund");
        assertNotEquals(request, RefundRequest.builder().amount(101).build());
        assertNotEquals(request, RefundRequest.builder().amount(100).reason("R").build());
        assertNotEquals(request, RefundRequest.builder().amount(100).metadata(Map.of("k", "v")).build());
        assertNotEquals(request, RefundRequest.builder().build());
        assertTrue(request.toString().contains("RefundRequest"));
        assertTrue(request.toString().contains("100"));
    }

    @Test
    void aRefundRequestChecksWhatWillBeSent() {
        assertThrows(IllegalArgumentException.class, () -> RefundRequest.builder().amount(0));
        assertThrows(IllegalArgumentException.class, () -> RefundRequest.builder().amount(-1));
        assertThrows(IllegalArgumentException.class, () -> RefundRequest.builder().reason(" "));
        assertThrows(IllegalArgumentException.class, () -> RefundRequest.builder().metadata(null));
        assertThrows(IllegalArgumentException.class, () -> RefundRequest.builder().idempotencyKey("bad\nkey"));
        assertThrows(IllegalArgumentException.class, () -> RefundRequest.builder().idempotencyKey(""));
    }

    private static String repeat(char c, int times) {
        StringBuilder out = new StringBuilder(times);
        for (int i = 0; i < times; i++) {
            out.append(c);
        }
        return out.toString();
    }
}
