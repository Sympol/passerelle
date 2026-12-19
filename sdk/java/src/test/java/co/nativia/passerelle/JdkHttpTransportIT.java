package co.nativia.passerelle;

import co.nativia.passerelle.error.NetworkException;
import co.nativia.passerelle.http.HttpMethod;
import co.nativia.passerelle.http.HttpRequest;
import co.nativia.passerelle.http.HttpResponse;
import co.nativia.passerelle.http.JdkHttpTransport;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.URI;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The JDK transport against real sockets: what it sends, what it throws and when. */
class JdkHttpTransportIT {

    private HttpServer server;
    private ExecutorService executor;
    private String baseUrl;
    private CountDownLatch slowRequestStarted;
    private volatile boolean slowHandlerSleeps = true;

    @BeforeEach
    void startServer() throws IOException {
        executor = Executors.newCachedThreadPool();
        slowRequestStarted = new CountDownLatch(1);
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.setExecutor(executor);
        server.createContext("/echo", exchange -> {
            try {
                byte[] requestBody = exchange.getRequestBody().readAllBytes();
                String text = "method=" + exchange.getRequestMethod()
                        + " query=" + exchange.getRequestURI().getRawQuery()
                        + " header=" + exchange.getRequestHeaders().getFirst("X-Test")
                        + " body=" + new String(requestBody, StandardCharsets.UTF_8);
                exchange.getResponseHeaders().add("X-Answer", "one");
                exchange.getResponseHeaders().add("X-Answer", "two");
                send(exchange, 201, text);
            } finally {
                exchange.close();
            }
        });
        server.createContext("/slow", exchange -> {
            try {
                slowRequestStarted.countDown();
                if (slowHandlerSleeps) {
                    sleep(500);
                }
                send(exchange, 200, "late");
            } catch (IOException clientWentAway) {
                // The client timed out or was interrupted: nothing to answer to.
            } finally {
                exchange.close();
            }
        });
        server.start();
        baseUrl = "http://127.0.0.1:" + server.getAddress().getPort();
    }

    @AfterEach
    void stopServer() {
        server.stop(0);
        executor.shutdownNow();
    }

    private static void send(HttpExchange exchange, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(bytes);
        }
    }

    private static void sleep(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        }
    }

    private HttpRequest request(String path, byte[] body, Duration timeout) {
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("X-Test", "hello");
        headers.put("Content-Type", "text/plain");
        return new HttpRequest(HttpMethod.POST, URI.create(baseUrl + path), headers, body, timeout);
    }

    @Test
    void sendsTheMethodTheQueryTheHeadersAndTheBodyAndReadsEveryAnswerHeader() throws Exception {
        JdkHttpTransport transport = new JdkHttpTransport();

        HttpResponse response = transport.send(
                request("/echo?x=1", "payload".getBytes(StandardCharsets.UTF_8), Duration.ofSeconds(5)));

        assertEquals(201, response.status());
        assertEquals("one", response.header("X-Answer").orElse(null));
        assertEquals("one", response.header("x-answer").orElse(null));
        String body = new String(response.body(), StandardCharsets.UTF_8);
        assertEquals("method=POST query=x=1 header=hello body=payload", body);
    }

    @Test
    void everyConstructorSendsWithItsOwnConfiguration() throws Exception {
        HttpResponse withTimeout = new JdkHttpTransport(Duration.ofSeconds(2))
                .send(request("/echo", null, Duration.ofSeconds(5)));
        assertEquals(201, withTimeout.status());
        assertTrue(new String(withTimeout.body(), StandardCharsets.UTF_8).contains("method=POST"));

        HttpClient tuned = HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .followRedirects(HttpClient.Redirect.NEVER)
                .build();
        HttpResponse withClient = new JdkHttpTransport(tuned)
                .send(request("/echo?x=2", null, Duration.ofSeconds(5)));
        assertEquals(201, withClient.status());
        assertTrue(new String(withClient.body(), StandardCharsets.UTF_8).contains("query=x=2"));
    }

    @Test
    void refusesToSendNothing() {
        JdkHttpTransport transport = new JdkHttpTransport();
        assertThrows(IllegalArgumentException.class, () -> transport.send(null));
        assertThrows(IllegalArgumentException.class, () -> new JdkHttpTransport((Duration) null));
        assertThrows(IllegalArgumentException.class, () -> new JdkHttpTransport(Duration.ZERO));
        assertThrows(IllegalArgumentException.class, () -> new JdkHttpTransport((HttpClient) null));
    }

    @Test
    void aRefusedConnectionBecomesANetworkErrorWithItsCause() throws Exception {
        int closedPort;
        try (ServerSocket socket = new ServerSocket(0)) {
            closedPort = socket.getLocalPort();
        }
        HttpRequest request = new HttpRequest(
                HttpMethod.GET,
                URI.create("http://127.0.0.1:" + closedPort + "/nothing"),
                Collections.emptyMap(),
                null,
                Duration.ofSeconds(2));

        NetworkException failure = assertThrows(NetworkException.class, () -> new JdkHttpTransport().send(request));

        assertNull(failure.idempotencyKey());
        assertNotNull(failure.getCause());
        assertTrue(failure.getCause() instanceof IOException);
        assertTrue(failure.getMessage().startsWith("GET http://127.0.0.1:" + closedPort + "/nothing"));
    }

    @Test
    void anAnswerThatComesTooLateBecomesANetworkError() {
        HttpRequest request = new HttpRequest(
                HttpMethod.GET,
                URI.create(baseUrl + "/slow"),
                Collections.emptyMap(),
                null,
                Duration.ofMillis(80));

        NetworkException failure = assertThrows(NetworkException.class, () -> new JdkHttpTransport().send(request));

        assertNull(failure.idempotencyKey());
        assertNotNull(failure.getCause());
        assertTrue(failure.getCause() instanceof IOException);
    }

    @Test
    void interruptingTheCallerBecomesANetworkErrorAndKeepsTheInterruptFlag() throws Exception {
        HttpRequest request = new HttpRequest(
                HttpMethod.GET,
                URI.create(baseUrl + "/slow"),
                Collections.emptyMap(),
                null,
                Duration.ofSeconds(10));
        AtomicReference<Throwable> thrown = new AtomicReference<>();
        AtomicBoolean interruptedAfterwards = new AtomicBoolean();
        Thread caller = new Thread(() -> {
            try {
                new JdkHttpTransport().send(request);
            } catch (Throwable failure) {
                thrown.set(failure);
                interruptedAfterwards.set(Thread.currentThread().isInterrupted());
                Thread.interrupted();
            }
        }, "transport-it-caller");

        caller.start();
        assertTrue(slowRequestStarted.await(3, TimeUnit.SECONDS), "the server should have received the call");
        caller.interrupt();
        caller.join(3000);

        assertTrue(!caller.isAlive(), "the call must stop when its thread is interrupted");
        assertNotNull(thrown.get());
        assertTrue(thrown.get() instanceof NetworkException, String.valueOf(thrown.get()));
        NetworkException failure = (NetworkException) thrown.get();
        assertNull(failure.idempotencyKey());
        assertTrue(failure.getCause() instanceof InterruptedException, String.valueOf(failure.getCause()));
        assertTrue(failure.getMessage().contains("interrupted"));
        assertTrue(interruptedAfterwards.get(), "the flag is set again so the caller keeps the signal");
    }
}
