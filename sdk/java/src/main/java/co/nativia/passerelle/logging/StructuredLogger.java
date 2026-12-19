package co.nativia.passerelle.logging;

import co.nativia.passerelle.util.Preconditions;

import java.util.Map;
import java.util.logging.Level;
import java.util.logging.Logger;

/**
 * Writes each event as one line with the JDK's own logger: {@code message key=value key=value}.
 *
 * <p>Nothing to add to the build, and your container routing {@code java.util.logging} already
 * picks it up. Hand it a name you recognise, e.g. {@code new StructuredLogger("passerelle")}.
 */
public final class StructuredLogger implements PasserelleLogger {

    private final Logger logger;
    private final LogLevel minimum;

    /**
     * Creates a logger that writes from INFO up.
     *
     * @param name the logger name, not {@code null}
     */
    public StructuredLogger(String name) {
        this(name, LogLevel.INFO);
    }

    /**
     * Creates a logger that writes from the given level up.
     *
     * @param name    the logger name, not {@code null}
     * @param minimum the quietest level worth writing
     */
    public StructuredLogger(String name, LogLevel minimum) {
        this.logger = Logger.getLogger(Preconditions.requireNonBlank(name, "name"));
        this.minimum = Preconditions.requireNonNull(minimum, "minimum");
    }

    @Override
    public boolean isEnabled(LogLevel level) {
        return level.ordinal() >= minimum.ordinal();
    }

    @Override
    public void log(LogEvent event) {
        if (!isEnabled(event.level())) {
            return;
        }
        logger.log(levelOf(event.level()), format(event), event.error().orElse(null));
    }

    private static String format(LogEvent event) {
        StringBuilder out = new StringBuilder(event.message());
        for (Map.Entry<String, Object> field : event.fields().entrySet()) {
            out.append(' ').append(field.getKey()).append('=').append(oneLine(field.getValue()));
        }
        return out.toString();
    }

    private static String oneLine(Object value) {
        return String.valueOf(value).replace("\r", "\\r").replace("\n", "\\n");
    }

    private static Level levelOf(LogLevel level) {
        switch (level) {
            case DEBUG:
                return Level.FINE;
            case INFO:
                return Level.INFO;
            case ERROR:
                return Level.SEVERE;
            case WARN:
            default:
                return Level.WARNING;
        }
    }
}
