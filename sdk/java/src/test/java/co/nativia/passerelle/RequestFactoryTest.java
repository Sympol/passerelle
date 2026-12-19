package co.nativia.passerelle;

import co.nativia.passerelle.config.PasserelleConfig;
import co.nativia.passerelle.http.HttpMethod;
import co.nativia.passerelle.http.HttpRequest;
import co.nativia.passerelle.request.ApiRequest;
import co.nativia.passerelle.request.RequestFactory;
import co.nativia.passerelle.util.Json;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RequestFactoryTest {

    private static PasserelleConfig.Builder config() {
        return PasserelleConfig.builder("https://pay.example/", "sk_test_secret")
                .requestTimeout(Duration.ofSeconds(7));
    }

    @Test
    void buildsAGetWithItsQueryAndTheHeadersTheClientOwns() {
        Map<String, Object> query = new LinkedHashMap<>();
        query.put("limit", 20);
        query.put("q", "a b/c");
        query.put("nil", null);

        HttpRequest request = new RequestFactory(config().build()).build(
                new ApiRequest(HttpMethod.GET, "/v1/payments", query, null, null));

        assertEquals(HttpMethod.GET, request.method());
        assertEquals("https://pay.example/v1/payments?limit=20&q=a%20b%2Fc", request.uri().toString());
        assertEquals("application/json", request.headers().get("Accept"));
        assertEquals("Bearer sk_test_secret", request.headers().get("Authorization"));
        assertEquals(RequestFactory.USER_AGENT, request.headers().get("User-Agent"));
        assertTrue(RequestFactory.USER_AGENT.startsWith("passerelle-java/"));
        assertFalse(request.headers().containsKey("Content-Type"));
        assertFalse(request.headers().containsKey("Idempotency-Key"));
        assertNull(request.body());
        assertEquals(Duration.ofSeconds(7), request.timeout());
    }

    @Test
    void aRequestWithoutQueryParametersHasNoQuestionMark() {
        Map<String, Object> onlyNull = new LinkedHashMap<>();
        onlyNull.put("nil", null);
        HttpRequest request = new RequestFactory(config().build()).build(
                new ApiRequest(HttpMethod.GET, "/v1/operators", onlyNull, null, null));
        assertEquals("https://pay.example/v1/operators", request.uri().toString());

        HttpRequest empty = new RequestFactory(config().build()).build(
                new ApiRequest(HttpMethod.GET, "/v1/operators", null, null, null));
        assertEquals("https://pay.example/v1/operators", empty.uri().toString());
    }

    @Test
    void buildsAPostWithIdempotencyKeyAJsonBodyAndNoNullField() {
        Map<String, Object> fields = new LinkedHashMap<>();
        fields.put("amount", 500);
        fields.put("currency", "XAF");
        fields.put("operator", null);
        fields.put("metadata", Map.of("cart", "7é"));

        HttpRequest request = new RequestFactory(config().build()).build(
                new ApiRequest(HttpMethod.POST, "/v1/payments", null, fields, "key-1"));

        assertEquals("https://pay.example/v1/payments", request.uri().toString());
        assertEquals("application/json", request.headers().get("Content-Type"));
        assertEquals("key-1", request.headers().get("Idempotency-Key"));
        assertEquals("Bearer sk_test_secret", request.headers().get("Authorization"));
        Map<String, Object> body = Json.parseObject(new String(request.body(), StandardCharsets.UTF_8));
        assertEquals(500L, body.get("amount"));
        assertEquals("XAF", body.get("currency"));
        assertEquals(Map.of("cart", "7é"), body.get("metadata"));
        assertFalse(body.containsKey("operator"));
    }

    @Test
    void aPostWithoutBodyCarriesNoContentType() {
        HttpRequest request = new RequestFactory(config().build()).build(
                new ApiRequest(HttpMethod.POST, "/v1/payments/pay_1/refresh", null, null, null));
        assertNull(request.body());
        assertFalse(request.headers().containsKey("Content-Type"));
        assertFalse(request.headers().containsKey("Idempotency-Key"));
    }

    @Test
    void aPostWithAnEmptyBodyStillSendsAnEmptyJsonObject() {
        HttpRequest request = new RequestFactory(config().build()).build(
                new ApiRequest(HttpMethod.POST, "/v1/payments/pay_1/refunds", null, Map.of(), "key-1"));
        assertEquals("{}", new String(request.body(), StandardCharsets.UTF_8));
        assertEquals("application/json", request.headers().get("Content-Type"));
    }

    @Test
    void theExtraHeadersOfTheConfigurationCannotOverrideTheOnesOfTheClient() {
        PasserelleConfig config = config()
                .header("X-Trace", "abc")
                .header("Authorization", "Bearer stolen")
                .header("Content-Type", "text/plain")
                .header("Accept", "text/html")
                .header("User-Agent", "evil")
                .header("Idempotency-Key", "fixed")
                .header("Host", "evil.example")
                .header("Connection", "close")
                .header("Content-Length", "10")
                .header("Expect", "100-continue")
                .header("Upgrade", "h2c")
                .build();

        HttpRequest request = new RequestFactory(config).build(
                new ApiRequest(HttpMethod.POST, "/v1/payments", null, Map.of("amount", 1), "key-1"));

        assertEquals("abc", request.headers().get("X-Trace"));
        assertEquals("application/json", request.headers().get("Accept"));
        assertEquals("Bearer sk_test_secret", request.headers().get("Authorization"));
        assertEquals(RequestFactory.USER_AGENT, request.headers().get("User-Agent"));
        assertEquals("key-1", request.headers().get("Idempotency-Key"));
        assertEquals("application/json", request.headers().get("Content-Type"));
        assertFalse(request.headers().containsKey("Host"));
        assertFalse(request.headers().containsKey("Connection"));
        assertFalse(request.headers().containsKey("Content-Length"));
        assertFalse(request.headers().containsKey("Expect"));
        assertFalse(request.headers().containsKey("Upgrade"));
        assertEquals(6, request.headers().size());
    }

    @Test
    void aPublicRequestCarriesNoSecretKey() {
        PasserelleConfig config = config().header("X-Trace", "abc").build();
        RequestFactory factory = new RequestFactory(config);

        HttpRequest request = factory.buildPublic(
                new ApiRequest(HttpMethod.GET, "/v1/checkout/pay_1", null, null, null));

        assertFalse(request.headers().containsKey("Authorization"));
        assertEquals("application/json", request.headers().get("Accept"));
        assertEquals("abc", request.headers().get("X-Trace"));
        assertEquals(RequestFactory.USER_AGENT, request.headers().get("User-Agent"));

        HttpRequest authenticated = factory.build(
                new ApiRequest(HttpMethod.GET, "/v1/payments/pay_1", null, null, null));
        assertEquals("Bearer sk_test_secret", authenticated.headers().get("Authorization"));
    }

    @Test
    void refusesMissingArguments() {
        assertThrows(IllegalArgumentException.class, () -> new RequestFactory(null));
        RequestFactory factory = new RequestFactory(config().build());
        assertThrows(IllegalArgumentException.class, () -> factory.build(null));
        assertThrows(IllegalArgumentException.class, () -> factory.buildPublic(null));
    }
}
