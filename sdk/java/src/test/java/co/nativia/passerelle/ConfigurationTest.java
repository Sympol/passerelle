package co.nativia.passerelle;

import co.nativia.passerelle.config.PasserelleConfig;
import co.nativia.passerelle.config.RetryPolicy;
import co.nativia.passerelle.logging.NoopLogger;
import co.nativia.passerelle.logging.PasserelleLogger;
import org.junit.jupiter.api.Test;

import java.net.URI;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ConfigurationTest {

    @Test
    void buildsADefaultConfiguration() {
        PasserelleConfig config = PasserelleConfig.builder("  https://pay.example///  ", "sk_test_1").build();

        assertEquals("https://pay.example", config.baseUrl());
        assertEquals(URI.create("https://pay.example"), config.baseUri());
        assertEquals("sk_test_1", config.apiKey());
        assertEquals(Duration.ofSeconds(5), config.connectTimeout());
        assertEquals(Duration.ofSeconds(30), config.requestTimeout());
        assertEquals(1, config.retryPolicy().maxAttempts());
        assertFalse(config.retryPolicy().retryOnNetwork());
        assertSame(NoopLogger.INSTANCE, config.logger());
        assertTrue(config.headers().isEmpty());
    }

    @Test
    void keepsWhatTheBuilderWasGiven() {
        PasserelleLogger logger = event -> { };
        RetryPolicy retry = RetryPolicy.standard();
        PasserelleConfig config = PasserelleConfig.builder("http://localhost:8787", "sk_test_2")
                .connectTimeout(Duration.ofSeconds(1))
                .requestTimeout(Duration.ofSeconds(2))
                .retryPolicy(retry)
                .logger(logger)
                .header("X-Trace", "abc")
                .header("X-Other", "def")
                .build();

        assertEquals("http://localhost:8787", config.baseUrl());
        assertEquals(Duration.ofSeconds(1), config.connectTimeout());
        assertEquals(Duration.ofSeconds(2), config.requestTimeout());
        assertSame(retry, config.retryPolicy());
        assertSame(logger, config.logger());
        assertEquals(new ArrayList<>(List.of("X-Trace", "X-Other")), new ArrayList<>(config.headers().keySet()));
        assertEquals("abc", config.headers().get("X-Trace"));
        assertThrows(UnsupportedOperationException.class, () -> config.headers().put("X-After", "x"));
    }

    @Test
    void aConfigurationDoesNotChangeWhenItsBuilderDoes() {
        PasserelleConfig.Builder builder = PasserelleConfig.builder("https://pay.example", "sk_test");
        PasserelleConfig first = builder.build();
        builder.header("X-Trace", "abc").requestTimeout(Duration.ofSeconds(10));
        PasserelleConfig second = builder.build();

        assertTrue(first.headers().isEmpty());
        assertEquals(Duration.ofSeconds(30), first.requestTimeout());
        assertEquals("abc", second.headers().get("X-Trace"));
        assertEquals(Duration.ofSeconds(10), second.requestTimeout());
        assertNotSame(first, second);
    }

    @Test
    void refusesAUrlThatIsNotAnHttpUrl() {
        String[] invalid = {
                null, "", "   ", "pay.example", "ftp://pay.example", "http://", "http:///path",
                "https://exa mple.com", "/relative", "://missing-scheme",
                "https://pay.example/v1?x=1", "https://pay.example#fragment"
        };
        for (String url : invalid) {
            assertThrows(IllegalArgumentException.class,
                    () -> PasserelleConfig.builder(url, "sk_test").build(), "should refuse: " + url);
        }
        assertThrows(IllegalArgumentException.class, () -> PasserelleConfig.builder(null, "sk_test").build());
    }

    @Test
    void refusesABlankKey() {
        assertThrows(IllegalArgumentException.class, () -> PasserelleConfig.builder("https://pay.example", null).build());
        assertThrows(IllegalArgumentException.class, () -> PasserelleConfig.builder("https://pay.example", " ").build());
        assertThrows(IllegalArgumentException.class, () -> PasserelleConfig.builder("https://pay.example", "").build());
    }

    @Test
    void refusesTimeoutsACommandCannotRespect() {
        PasserelleConfig.Builder builder = PasserelleConfig.builder("https://pay.example", "sk_test");
        assertThrows(IllegalArgumentException.class, () -> builder.connectTimeout(Duration.ZERO));
        assertThrows(IllegalArgumentException.class, () -> builder.connectTimeout(Duration.ofSeconds(-1)));
        assertThrows(IllegalArgumentException.class, () -> builder.connectTimeout(null));
        assertThrows(IllegalArgumentException.class, () -> builder.requestTimeout(Duration.ZERO));
        assertThrows(IllegalArgumentException.class, () -> builder.requestTimeout(null));
        assertThrows(IllegalArgumentException.class, () -> builder.retryPolicy(null));
        assertThrows(IllegalArgumentException.class, () -> builder.logger(null));
    }

    @Test
    void refusesAHeaderThatWouldBreakTheHttpMessage() {
        PasserelleConfig.Builder builder = PasserelleConfig.builder("https://pay.example", "sk_test");
        assertThrows(IllegalArgumentException.class, () -> builder.header("", "x"));
        assertThrows(IllegalArgumentException.class, () -> builder.header("Bad Name", "x"));
        assertThrows(IllegalArgumentException.class, () -> builder.header("X-Test", "a\nb"));
        assertThrows(IllegalArgumentException.class, () -> builder.header("X-Test", "a\rb"));
        assertThrows(IllegalArgumentException.class, () -> builder.header("X-Test", "a\u0001b"));
        assertThrows(IllegalArgumentException.class, () -> builder.header("X-Test", "a\u007fb"));
        assertThrows(IllegalArgumentException.class, () -> builder.header("X-Test", " "));
        assertThrows(IllegalArgumentException.class, () -> builder.header(null, "x"));
        assertThrows(IllegalArgumentException.class, () -> builder.header("X-Test", null));
        builder.header("X_Custom-1.2", "value");
        assertEquals("value", builder.build().headers().get("X_Custom-1.2"));
    }

    @Test
    void theNoRetryPolicyNeverRetries() {
        RetryPolicy none = RetryPolicy.none();

        assertEquals(1, none.maxAttempts());
        assertFalse(none.retryOnNetwork());
        assertFalse(none.retryOnStatus(500));
        assertFalse(none.retryOnStatus(429));
        assertFalse(none.retryOnStatus(200));
    }

    @Test
    void theStandardPolicyRetriesLostConnectionsServerErrorsAnd429() {
        RetryPolicy standard = RetryPolicy.standard();

        assertEquals(3, standard.maxAttempts());
        assertTrue(standard.retryOnNetwork());
        assertTrue(standard.retryOnStatus(500));
        assertTrue(standard.retryOnStatus(503));
        assertTrue(standard.retryOnStatus(429));
        assertFalse(standard.retryOnStatus(400));
        assertFalse(standard.retryOnStatus(404));
        assertFalse(standard.retryOnStatus(200));
    }

    @Test
    void buildsACustomPolicy() {
        RetryPolicy policy = RetryPolicy.builder()
                .maxAttempts(5)
                .initialBackoff(Duration.ofMillis(100))
                .multiplier(2)
                .maxBackoff(Duration.ofMillis(250))
                .jitter(0)
                .retryOnNetwork(false)
                .retryOnStatus(status -> status == 418)
                .build();

        assertEquals(5, policy.maxAttempts());
        assertFalse(policy.retryOnNetwork());
        assertTrue(policy.retryOnStatus(418));
        assertFalse(policy.retryOnStatus(500));
        assertEquals(Duration.ofMillis(100), policy.backoff(1, new FixedRandom(0.5)));
        assertEquals(Duration.ofMillis(200), policy.backoff(2, new FixedRandom(0.5)));
        assertEquals(Duration.ofMillis(250), policy.backoff(3, new FixedRandom(0.5)));
        assertEquals(Duration.ofMillis(250), policy.backoff(10, new FixedRandom(0.5)));
    }

    @Test
    void backoffGrowsExponentiallyAndJitterStaysInItsShare() {
        RetryPolicy policy = RetryPolicy.builder()
                .initialBackoff(Duration.ofMillis(100))
                .jitter(0.25)
                .maxBackoff(Duration.ofSeconds(5))
                .build();

        assertEquals(Duration.ofMillis(75), policy.backoff(1, new FixedRandom(0.0)));
        assertEquals(Duration.ofMillis(125), policy.backoff(1, new FixedRandom(1.0)));
        assertEquals(Duration.ofMillis(100), policy.backoff(1, new FixedRandom(0.5)));
        assertEquals(Duration.ofMillis(150), policy.backoff(2, new FixedRandom(0.0)));
        assertEquals(Duration.ofMillis(250), policy.backoff(2, new FixedRandom(1.0)));
        assertEquals(Duration.ofMillis(600), policy.backoff(4, new FixedRandom(0.0)));
    }

    @Test
    void backoffNeverGoesBelowOneMillisecond() {
        RetryPolicy policy = RetryPolicy.builder()
                .initialBackoff(Duration.ofMillis(1))
                .jitter(1)
                .build();
        assertEquals(Duration.ofMillis(1), policy.backoff(1, new FixedRandom(0.0)));
    }

    @Test
    void refusesAPolicyThatMakesNoSense() {
        assertThrows(IllegalArgumentException.class, () -> RetryPolicy.builder().maxAttempts(0));
        assertThrows(IllegalArgumentException.class, () -> RetryPolicy.builder().initialBackoff(Duration.ZERO));
        assertThrows(IllegalArgumentException.class, () -> RetryPolicy.builder().initialBackoff(null));
        assertThrows(IllegalArgumentException.class, () -> RetryPolicy.builder().multiplier(0.5));
        assertThrows(IllegalArgumentException.class, () -> RetryPolicy.builder().multiplier(Double.NaN));
        assertThrows(IllegalArgumentException.class, () -> RetryPolicy.builder().maxBackoff(Duration.ZERO));
        assertThrows(IllegalArgumentException.class, () -> RetryPolicy.builder().jitter(-0.01));
        assertThrows(IllegalArgumentException.class, () -> RetryPolicy.builder().jitter(1.01));
        assertThrows(IllegalArgumentException.class, () -> RetryPolicy.builder().jitter(Double.NaN));
        assertThrows(IllegalArgumentException.class, () -> RetryPolicy.builder().retryOnStatus(null));
        assertTrue(RetryPolicy.builder().jitter(0).build().backoff(1, new FixedRandom(0.5)).toMillis() > 0);
        assertTrue(RetryPolicy.builder().jitter(1).build().maxAttempts() > 0);
        assertTrue(RetryPolicy.builder().multiplier(1).build().maxAttempts() > 0);
    }

    @Test
    void refusesToComputeABackoffForAttemptZeroOrWithoutRandom() {
        RetryPolicy policy = RetryPolicy.standard();
        assertThrows(IllegalArgumentException.class, () -> policy.backoff(0, new FixedRandom(0.5)));
        assertThrows(IllegalArgumentException.class, () -> policy.backoff(-1, new FixedRandom(0.5)));
        assertThrows(IllegalArgumentException.class, () -> policy.backoff(1, null));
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
