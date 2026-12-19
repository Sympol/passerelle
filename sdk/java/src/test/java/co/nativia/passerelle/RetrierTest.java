package co.nativia.passerelle;

import co.nativia.passerelle.config.RetryPolicy;
import co.nativia.passerelle.error.NetworkException;
import co.nativia.passerelle.http.HttpMethod;
import co.nativia.passerelle.http.HttpRequest;
import co.nativia.passerelle.http.HttpResponse;
import co.nativia.passerelle.http.Transport;
import co.nativia.passerelle.request.Retrier;
import co.nativia.passerelle.request.Sleeper;
import org.junit.jupiter.api.Test;

import java.net.URI;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Deque;
import java.util.List;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;

class RetrierTest {

    private static final HttpRequest REQUEST = new HttpRequest(
            HttpMethod.POST,
            URI.create("https://pay.example/v1/payments"),
            Collections.singletonMap("Idempotency-Key", "key-1"),
            new byte[] {1},
            Duration.ofSeconds(1));

    @Test
    void returnsTheFirstAnswerWhenThePolicySaysNotToRetry() throws Exception {
        ScriptedTransport transport = new ScriptedTransport(answer(200));
        RecordingSleeper sleeper = new RecordingSleeper();

        HttpResponse response = new Retrier(RetryPolicy.none(), new FixedRandom(0.5), sleeper)
                .send(transport, REQUEST, "key-1");

        assertEquals(200, response.status());
        assertEquals(1, transport.requests.size());
        assertEquals(Collections.emptyList(), sleeper.waits);
    }

    @Test
    void retriesAStatusThePolicyAllowsUntilItSucceeds() throws Exception {
        ScriptedTransport transport = new ScriptedTransport(answer(503), answer(500), answer(200));
        RecordingSleeper sleeper = new RecordingSleeper();
        RetryPolicy policy = RetryPolicy.builder()
                .maxAttempts(3)
                .initialBackoff(Duration.ofMillis(10))
                .multiplier(2)
                .jitter(0)
                .build();

        HttpResponse response = new Retrier(policy, new FixedRandom(0.5), sleeper).send(transport, REQUEST, "key-1");

        assertEquals(200, response.status());
        assertEquals(3, transport.requests.size());
        assertEquals(List.of(Duration.ofMillis(10), Duration.ofMillis(20)), sleeper.waits);
        assertSame(REQUEST, transport.requests.get(0));
        assertSame(REQUEST, transport.requests.get(2), "the same request, key included, is sent again");
    }

    @Test
    void returnsTheLastAnswerWhenTheAttemptsAreSpent() throws Exception {
        ScriptedTransport transport = new ScriptedTransport(answer(503), answer(429));
        RecordingSleeper sleeper = new RecordingSleeper();
        RetryPolicy policy = RetryPolicy.builder()
                .maxAttempts(2)
                .initialBackoff(Duration.ofMillis(5))
                .jitter(0)
                .build();

        HttpResponse response = new Retrier(policy, new FixedRandom(0.5), sleeper).send(transport, REQUEST, "key-1");

        assertEquals(429, response.status());
        assertEquals(2, transport.requests.size());
        assertEquals(List.of(Duration.ofMillis(5)), sleeper.waits);
    }

    @Test
    void retriesALostConnectionUntilItSucceeds() throws Exception {
        ScriptedTransport transport = new ScriptedTransport(
                new NetworkException("lost", null),
                new NetworkException("lost", null),
                answer(201));
        RecordingSleeper sleeper = new RecordingSleeper();
        RetryPolicy policy = RetryPolicy.builder()
                .maxAttempts(3)
                .initialBackoff(Duration.ofMillis(1))
                .jitter(0)
                .build();

        HttpResponse response = new Retrier(policy, new FixedRandom(0.5), sleeper).send(transport, REQUEST, "key-1");

        assertEquals(201, response.status());
        assertEquals(3, transport.requests.size());
        assertEquals(2, sleeper.waits.size());
    }

    @Test
    void givesTheKeyBackWhenEveryAttemptIsLost() {
        ScriptedTransport transport = new ScriptedTransport(
                new NetworkException("lost", null), new NetworkException("lost", null));
        RetryPolicy policy = RetryPolicy.builder()
                .maxAttempts(2)
                .initialBackoff(Duration.ofMillis(1))
                .jitter(0)
                .build();

        NetworkException failure = assertThrows(NetworkException.class,
                () -> new Retrier(policy, new FixedRandom(0.5), new RecordingSleeper()).send(transport, REQUEST, "key-1"));

        assertEquals("key-1", failure.idempotencyKey());
        assertEquals("lost", failure.getMessage());
        assertEquals(NetworkException.class, failure.getCause().getClass());
        assertEquals(2, transport.requests.size());
    }

    @Test
    void keepsAKeyTheFailureAlreadyHadAndTheFailureItself() {
        NetworkException original = new NetworkException("lost", "key-1");
        ScriptedTransport transport = new ScriptedTransport(original);

        NetworkException failure = assertThrows(NetworkException.class,
                () -> new Retrier(RetryPolicy.none(), new FixedRandom(0.5), new RecordingSleeper())
                        .send(transport, REQUEST, "key-1"));

        assertSame(original, failure);
        assertEquals("key-1", failure.idempotencyKey());
    }

    @Test
    void doesNotRetryANetworkErrorWhenThePolicySaysNotTo() {
        ScriptedTransport transport = new ScriptedTransport(
                new NetworkException("lost", null), answer(200));
        RetryPolicy policy = RetryPolicy.builder().maxAttempts(3).retryOnNetwork(false).build();

        NetworkException failure = assertThrows(NetworkException.class,
                () -> new Retrier(policy, new FixedRandom(0.5), new RecordingSleeper()).send(transport, REQUEST, "key-1"));

        assertEquals("key-1", failure.idempotencyKey());
        assertEquals(1, transport.requests.size());
    }

    @Test
    void doesNotRetryAStatusThePolicyDoesNotRetry() throws Exception {
        ScriptedTransport transport = new ScriptedTransport(answer(400), answer(200));
        RetryPolicy policy = RetryPolicy.builder().maxAttempts(3).build();

        HttpResponse response = new Retrier(policy, new FixedRandom(0.5), new RecordingSleeper())
                .send(transport, REQUEST, "key-1");

        assertEquals(400, response.status());
        assertEquals(1, transport.requests.size());
    }

    @Test
    void aCustomStatusPredicateIsUsed() throws Exception {
        ScriptedTransport transport = new ScriptedTransport(answer(418), answer(200));
        RetryPolicy policy = RetryPolicy.builder().maxAttempts(2).retryOnStatus(status -> status == 418).build();

        HttpResponse response = new Retrier(policy, new FixedRandom(0.5), new RecordingSleeper())
                .send(transport, REQUEST, "key-1");

        assertEquals(200, response.status());
        assertEquals(2, transport.requests.size());
    }

    @Test
    void anInterruptedWaitIsANetworkErrorCarryingTheKey() {
        ScriptedTransport transport = new ScriptedTransport(answer(503));
        RecordingSleeper sleeper = new RecordingSleeper();
        sleeper.failure = new NetworkException("interrupted while waiting to try again", null);
        RetryPolicy policy = RetryPolicy.builder()
                .maxAttempts(3)
                .initialBackoff(Duration.ofMillis(1))
                .jitter(0)
                .build();

        NetworkException failure = assertThrows(NetworkException.class,
                () -> new Retrier(policy, new FixedRandom(0.5), sleeper).send(transport, REQUEST, "key-1"));

        assertEquals("key-1", failure.idempotencyKey());
        assertSame(sleeper.failure, failure.getCause());
        assertEquals(1, transport.requests.size());
        assertEquals(1, sleeper.waits.size());
    }

    @Test
    void theDefaultConstructorUsesTheRealRandomAndSleeper() throws Exception {
        ScriptedTransport transport = new ScriptedTransport(answer(200));
        Retrier retrier = new Retrier(RetryPolicy.none());
        assertEquals(200, retrier.send(transport, REQUEST, null).status());
    }

    @Test
    void refusesMissingArguments() {
        RetryPolicy policy = RetryPolicy.none();
        assertThrows(IllegalArgumentException.class, () -> new Retrier(null));
        assertThrows(IllegalArgumentException.class, () -> new Retrier(policy, null, new RecordingSleeper()));
        assertThrows(IllegalArgumentException.class, () -> new Retrier(policy, new FixedRandom(0.5), (Sleeper) null));
        Retrier retrier = new Retrier(policy, new FixedRandom(0.5), new RecordingSleeper());
        assertThrows(IllegalArgumentException.class, () -> retrier.send(null, REQUEST, null));
        assertThrows(IllegalArgumentException.class, () -> retrier.send(new ScriptedTransport(), null, null));
    }

    private static HttpResponse answer(int status) {
        return new HttpResponse(status, Collections.emptyMap(), null);
    }

    private static final class ScriptedTransport implements Transport {

        private final Deque<Object> answers = new ArrayDeque<>();
        private final List<HttpRequest> requests = new ArrayList<>();

        private ScriptedTransport(Object... answers) {
            Collections.addAll(this.answers, answers);
        }

        @Override
        public HttpResponse send(HttpRequest request) throws NetworkException {
            requests.add(request);
            Object next = answers.removeFirst();
            if (next instanceof NetworkException) {
                throw (NetworkException) next;
            }
            return (HttpResponse) next;
        }
    }

    private static final class RecordingSleeper implements Sleeper {

        private final List<Duration> waits = new ArrayList<>();
        private NetworkException failure;

        @Override
        public void sleep(Duration duration) throws NetworkException {
            waits.add(duration);
            if (failure != null) {
                throw failure;
            }
        }
    }

    private static final class FixedRandom extends Random {

        private static final long serialVersionUID = 1L;
        private final double value;

        private FixedRandom(double value) {
            this.value = value;
        }

        @Override
        public double nextDouble() {
            return value;
        }
    }
}
