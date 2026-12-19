package co.nativia.passerelle.logging;

/**
 * Where the client writes what it does.
 *
 * <p>Pass {@link NoopLogger#INSTANCE} to stay silent (the default), or
 * {@link StructuredLogger} to write one line per event with the standard logger of the JDK. Write
 * your own to send the events to SLF4J, Log4j or whatever your project already uses.
 *
 * <p>The client never hands a secret to a logger: the API key and the {@code Authorization} header
 * are redacted before anything is written.
 */
@FunctionalInterface
public interface PasserelleLogger {

    /**
     * Writes one event.
     *
     * @param event what happened, already free of secrets
     */
    void log(LogEvent event);

    /**
     * Says whether an event of this level would be written, so the client can skip the work of
     * building it.
     *
     * @param level the level to test
     * @return {@code true} when {@link #log} would do something with it
     */
    default boolean isEnabled(LogLevel level) {
        return true;
    }
}
