package co.nativia.passerelle;

import co.nativia.passerelle.http.HttpMethod;
import co.nativia.passerelle.http.HttpRequest;
import co.nativia.passerelle.http.HttpResponse;
import co.nativia.passerelle.request.Sleeper;
import co.nativia.passerelle.error.NetworkException;
import org.junit.jupiter.api.Test;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class HttpTypesTest {

    @Test
    void anHttpRequestCopiesItsBodyAndHeaders() {
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("Accept", "application/json");
        byte[] body = "{\"a\":1}".getBytes(StandardCharsets.UTF_8);
        HttpRequest request = new HttpRequest(
                HttpMethod.POST, URI.create("https://pay.example/v1/payments"), headers, body, Duration.ofSeconds(3));

        headers.put("X-After", "x");
        body[0] = '!';
        byte[] handedOut = request.body();
        handedOut[0] = '?';

        assertEquals(HttpMethod.POST, request.method());
        assertEquals(URI.create("https://pay.example/v1/payments"), request.uri());
        assertEquals(Collections.singletonMap("Accept", "application/json"), request.headers());
        assertArrayEquals("{\"a\":1}".getBytes(StandardCharsets.UTF_8), request.body());
        assertEquals(Duration.ofSeconds(3), request.timeout());
        assertThrows(UnsupportedOperationException.class, () -> request.headers().put("X", "y"));
    }

    @Test
    void anHttpRequestMayHaveNoBody() {
        HttpRequest request = new HttpRequest(
                HttpMethod.GET, URI.create("https://pay.example/health"), Collections.emptyMap(), null, Duration.ofSeconds(1));
        assertNull(request.body());
    }

    @Test
    void anHttpRequestRefusesWhatItCannotSend() {
        URI uri = URI.create("https://pay.example");
        Duration timeout = Duration.ofSeconds(1);
        assertThrows(IllegalArgumentException.class,
                () -> new HttpRequest(null, uri, Collections.emptyMap(), null, timeout));
        assertThrows(IllegalArgumentException.class,
                () -> new HttpRequest(HttpMethod.GET, null, Collections.emptyMap(), null, timeout));
        assertThrows(IllegalArgumentException.class,
                () -> new HttpRequest(HttpMethod.GET, uri, null, null, timeout));
        assertThrows(IllegalArgumentException.class,
                () -> new HttpRequest(HttpMethod.GET, uri, Collections.emptyMap(), null, null));
        assertThrows(IllegalArgumentException.class,
                () -> new HttpRequest(HttpMethod.GET, uri, Collections.emptyMap(), null, Duration.ZERO));
    }

    @Test
    void anHttpResponseCopiesItsHeadersAndBodyAndReadsAHeaderWhateverTheCase() {
        Map<String, List<String>> headers = new LinkedHashMap<>();
        headers.put("Content-Type", new ArrayList<>(List.of("application/json")));
        headers.put("Idempotent-Replayed", List.of("true"));
        headers.put("Empty", new ArrayList<>());
        byte[] body = "hi".getBytes(StandardCharsets.UTF_8);
        HttpResponse response = new HttpResponse(200, headers, body);

        headers.get("Content-Type").add("text/plain");
        headers.put("X-After", List.of("x"));
        body[0] = 'H';
        byte[] handedOut = response.body();
        handedOut[0] = '?';

        assertEquals(200, response.status());
        assertEquals(List.of("application/json"), response.headers().get("Content-Type"));
        assertNull(response.headers().get("X-After"));
        assertEquals("hi", new String(response.body(), StandardCharsets.UTF_8));
        assertEquals(Optional.of("application/json"), response.header("content-type"));
        assertEquals(Optional.of("true"), response.header("IDEMPOTENT-REPLAYED"));
        assertEquals(Optional.empty(), response.header("Missing"));
        assertEquals(Optional.empty(), response.header("Empty"));
        assertThrows(UnsupportedOperationException.class, () -> response.headers().put("X", List.of("y")));
        assertThrows(UnsupportedOperationException.class, () -> response.headers().get("Content-Type").add("x"));
    }

    @Test
    void anHttpResponseToleratesAnEmptyAnswer() {
        HttpResponse response = new HttpResponse(204, null, null);

        assertEquals(204, response.status());
        assertTrue(response.headers().isEmpty());
        assertEquals(0, response.body().length);
        assertEquals(Optional.empty(), response.header("anything"));

        Map<String, List<String>> withNull = new LinkedHashMap<>();
        withNull.put("X-Null", null);
        assertTrue(new HttpResponse(200, withNull, null).headers().get("X-Null").isEmpty());
    }

    @Test
    void theRealSleeperWaitsAndTurnsAnInterruptionIntoANetworkError() throws Exception {
        Sleeper.REAL.sleep(Duration.ofMillis(1));

        Thread.currentThread().interrupt();
        try {
            NetworkException interrupted = assertThrows(
                    NetworkException.class, () -> Sleeper.REAL.sleep(Duration.ofMillis(1)));
            assertTrue(Thread.currentThread().isInterrupted(), "the interrupt flag is set again");
            assertTrue(interrupted.getCause() instanceof InterruptedException);
        } finally {
            Thread.interrupted();
        }
    }
}
