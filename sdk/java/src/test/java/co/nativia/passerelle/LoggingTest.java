package co.nativia.passerelle;

import co.nativia.passerelle.logging.LogEvent;
import co.nativia.passerelle.logging.LogLevel;
import co.nativia.passerelle.logging.NoopLogger;
import co.nativia.passerelle.logging.Redactor;
import co.nativia.passerelle.logging.StructuredLogger;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.logging.Handler;
import java.util.logging.Level;
import java.util.logging.LogRecord;
import java.util.logging.Logger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class LoggingTest {

    @Test
    void buildsAnEventWhoseFieldsCannotBeChanged() {
        IllegalStateException failure = new IllegalStateException("boom");
        LogEvent event = LogEvent.builder(LogLevel.WARN, "passerelle api error")
                .with("status", 400)
                .with("missing", null)
                .error(failure)
                .build();

        assertEquals(LogLevel.WARN, event.level());
        assertEquals("passerelle api error", event.message());
        assertEquals(List.of("status", "missing"), new ArrayList<>(event.fields().keySet()));
        assertEquals(400, event.fields().get("status"));
        assertTrue(event.fields().containsKey("missing"));
        assertNull(event.fields().get("missing"));
        assertSame(failure, event.error().get());
        assertThrows(UnsupportedOperationException.class, () -> event.fields().put("x", 1));
        assertTrue(LogEvent.builder(LogLevel.INFO, "without failure").build().error().isEmpty());
    }

    @Test
    void refusesAnEventWithoutALevelOrAMessage() {
        assertThrows(IllegalArgumentException.class, () -> LogEvent.builder(null, "message"));
        assertThrows(IllegalArgumentException.class, () -> LogEvent.builder(LogLevel.INFO, null));
        assertThrows(IllegalArgumentException.class, () -> LogEvent.builder(LogLevel.INFO, "message").with(null, 1));
    }

    @Test
    void theNoopLoggerWritesNothingAndEnablesNothing() {
        NoopLogger logger = NoopLogger.INSTANCE;

        for (LogLevel level : LogLevel.values()) {
            assertFalse(logger.isEnabled(level));
        }
        logger.log(LogEvent.builder(LogLevel.ERROR, "never written").build());
        assertSame(NoopLogger.INSTANCE, NoopLogger.INSTANCE);
    }

    @Test
    void theStructuredLoggerWritesOneLinePerEventWithItsFields() {
        String name = "passerelle.test." + System.nanoTime();
        Logger jul = Logger.getLogger(name);
        jul.setUseParentHandlers(false);
        jul.setLevel(Level.ALL);
        CapturingHandler handler = new CapturingHandler();
        handler.setLevel(Level.ALL);
        jul.addHandler(handler);
        try {
            StructuredLogger logger = new StructuredLogger(name, LogLevel.DEBUG);

            for (LogLevel level : LogLevel.values()) {
                assertTrue(logger.isEnabled(level));
            }
            logger.log(LogEvent.builder(LogLevel.INFO, "passerelle response")
                    .with("status", 201)
                    .with("multiline", "a\nb")
                    .build());
            logger.log(LogEvent.builder(LogLevel.DEBUG, "passerelle request").with("attempt", 1).build());
            logger.log(LogEvent.builder(LogLevel.WARN, "passerelle api error").with("category", "VALIDATION").build());
            IllegalStateException failure = new IllegalStateException("boom");
            logger.log(LogEvent.builder(LogLevel.ERROR, "passerelle could not read the answer").error(failure).build());

            assertEquals(4, handler.records.size());
            assertEquals(Level.INFO, handler.records.get(0).getLevel());
            assertEquals(Level.FINE, handler.records.get(1).getLevel());
            assertEquals(Level.WARNING, handler.records.get(2).getLevel());
            assertEquals(Level.SEVERE, handler.records.get(3).getLevel());
            assertEquals("passerelle response status=201 multiline=a\\nb", handler.records.get(0).getMessage());
            assertEquals("passerelle request attempt=1", handler.records.get(1).getMessage());
            assertEquals("passerelle api error category=VALIDATION", handler.records.get(2).getMessage());
            assertEquals("passerelle could not read the answer", handler.records.get(3).getMessage());
            assertSame(failure, handler.records.get(3).getThrown());
            assertNull(handler.records.get(0).getThrown());
        } finally {
            jul.removeHandler(handler);
        }
    }

    @Test
    void theStructuredLoggerKeepsQuietBelowItsMinimum() {
        String name = "passerelle.test." + System.nanoTime();
        Logger jul = Logger.getLogger(name);
        jul.setUseParentHandlers(false);
        jul.setLevel(Level.ALL);
        CapturingHandler handler = new CapturingHandler();
        handler.setLevel(Level.ALL);
        jul.addHandler(handler);
        try {
            StructuredLogger logger = new StructuredLogger(name, LogLevel.INFO);

            assertFalse(logger.isEnabled(LogLevel.DEBUG));
            assertTrue(logger.isEnabled(LogLevel.INFO));
            assertTrue(logger.isEnabled(LogLevel.WARN));
            assertTrue(logger.isEnabled(LogLevel.ERROR));
            logger.log(LogEvent.builder(LogLevel.DEBUG, "not written").build());
            logger.log(LogEvent.builder(LogLevel.INFO, "written").build());
            assertEquals(1, handler.records.size());
            assertEquals("written", handler.records.get(0).getMessage());

            StructuredLogger byDefault = new StructuredLogger(name);
            assertFalse(byDefault.isEnabled(LogLevel.DEBUG));
            assertTrue(byDefault.isEnabled(LogLevel.INFO));
        } finally {
            jul.removeHandler(handler);
        }
    }

    @Test
    void theStructuredLoggerRefusesAnInvalidNameOrMinimum() {
        assertThrows(IllegalArgumentException.class, () -> new StructuredLogger(null));
        assertThrows(IllegalArgumentException.class, () -> new StructuredLogger(" "));
        assertThrows(IllegalArgumentException.class, () -> new StructuredLogger("passerelle.test", null));
    }

    @Test
    void redactsTheHeadersThatCarryASecretAndNothingElse() {
        assertEquals("***", Redactor.headerValue("Authorization", "Bearer sk_live_secret"));
        assertEquals("***", Redactor.headerValue("authorization", "Bearer sk_live_secret"));
        assertEquals("***", Redactor.headerValue("Proxy-Authorization", "Basic abc"));
        assertEquals("***", Redactor.headerValue("X-Api-Key", "key"));
        assertEquals("***", Redactor.headerValue("Api-Key", "key"));
        assertEquals("***", Redactor.headerValue("Cookie", "session=abc"));
        assertEquals("***", Redactor.headerValue("Set-Cookie", "session=abc"));
        assertEquals("abc", Redactor.headerValue("X-Trace", "abc"));
        assertEquals("abc", Redactor.headerValue(null, "abc"));

        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("X-Trace", "abc");
        headers.put("Authorization", "Bearer sk_live_secret");
        headers.put("Cookie", "session=abc");
        headers.put("Accept", "application/json");

        Map<String, String> redacted = Redactor.headers(headers);

        assertEquals("abc", redacted.get("X-Trace"));
        assertEquals("***", redacted.get("Authorization"));
        assertEquals("***", redacted.get("Cookie"));
        assertEquals("application/json", redacted.get("Accept"));
        assertEquals(List.of("Accept", "Authorization", "Cookie", "X-Trace"), new ArrayList<>(redacted.keySet()));
        assertEquals("Bearer sk_live_secret", headers.get("Authorization"), "the original is left alone");
    }

    private static final class CapturingHandler extends Handler {

        private final List<LogRecord> records = new ArrayList<>();

        @Override
        public void publish(LogRecord record) {
            records.add(record);
        }

        @Override
        public void flush() {
        }

        @Override
        public void close() {
        }
    }
}
