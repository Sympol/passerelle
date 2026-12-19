package co.nativia.passerelle.util;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;

/** Reads and writes the ISO 8601 instants the API uses, e.g. {@code 2026-12-16T09:05:00.000Z}. */
public final class Dates {

    private Dates() {
    }

    /**
     * Returns the instant it points at.
     *
     * @param text an ISO 8601 date-time, with an offset ({@code Z}) or none (read as UTC)
     * @return the instant it points at
     * @throws java.time.format.DateTimeParseException when the text is not an ISO 8601 instant
     */
    public static Instant parse(String text) {
        String value = Preconditions.requireNonBlank(text, "text");
        try {
            return OffsetDateTime.parse(value).toInstant();
        } catch (DateTimeParseException offsetless) {
            try {
                return Instant.parse(value);
            } catch (DateTimeParseException alsoNot) {
                throw offsetless;
            }
        }
    }

    /**
     * Returns the ISO 8601 text Passerelle reads and sends.
     *
     * @param instant the instant to write, not {@code null}
     * @return the ISO 8601 text Passerelle reads and sends
     */
    public static String format(Instant instant) {
        return DateTimeFormatter.ISO_INSTANT.format(Preconditions.requireNonNull(instant, "instant"));
    }
}
