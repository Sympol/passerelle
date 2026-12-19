package co.nativia.passerelle.logging;

import co.nativia.passerelle.util.Preconditions;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/**
 * One thing worth writing: a level, a message, and the fields that go with it.
 *
 * <p>Immutable. Built with {@link #builder(LogLevel, String)}.
 */
public final class LogEvent {

    private final LogLevel level;
    private final String message;
    private final Map<String, Object> fields;
    private final Throwable error;

    private LogEvent(Builder builder) {
        this.level = builder.level;
        this.message = builder.message;
        this.fields = Collections.unmodifiableMap(new LinkedHashMap<>(builder.fields));
        this.error = builder.error;
    }

    /**
     * Returns a new builder.
     *
     * @param level   the level, not {@code null}
     * @param message the message, not {@code null}
     * @return a new builder
     */
    public static Builder builder(LogLevel level, String message) {
        return new Builder(
                Preconditions.requireNonNull(level, "level"),
                Preconditions.requireNonNull(message, "message"));
    }

    /**
     * Returns the level, never {@code null}.
     *
     * @return the level, never {@code null}
     */
    public LogLevel level() {
        return level;
    }

    /**
     * Returns the message, never {@code null}.
     *
     * @return the message, never {@code null}
     */
    public String message() {
        return message;
    }

    /**
     * Returns the fields, in insertion order, never {@code null}.
     *
     * @return the fields, in insertion order, never {@code null}
     */
    public Map<String, Object> fields() {
        return fields;
    }

    /**
     * Returns the failure that came with the event, when there is one.
     *
     * @return the failure that came with the event, when there is one
     */
    public Optional<Throwable> error() {
        return Optional.ofNullable(error);
    }

    /** Builds a {@link LogEvent}. */
    public static final class Builder {

        private final LogLevel level;
        private final String message;
        private final Map<String, Object> fields = new LinkedHashMap<>();
        private Throwable error;

        private Builder(LogLevel level, String message) {
            this.level = level;
            this.message = message;
        }

        /**
         * Adds one field to the event.
         *
         * @param key   the field name, not {@code null}
         * @param value the field value, never a secret
         * @return this builder
         */
        public Builder with(String key, Object value) {
            fields.put(Preconditions.requireNonNull(key, "key"), value);
            return this;
        }

        /**
         * Attaches the failure to the event.
         *
         * @param throwable the failure to attach
         * @return this builder
         */
        public Builder error(Throwable throwable) {
            this.error = throwable;
            return this;
        }

        /**
         * Returns the event.
         *
         * @return the event
         */
        public LogEvent build() {
            return new LogEvent(this);
        }
    }
}
