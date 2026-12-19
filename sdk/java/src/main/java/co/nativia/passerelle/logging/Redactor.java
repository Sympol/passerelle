package co.nativia.passerelle.logging;

import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/**
 * Hides the values that must never reach a log file.
 *
 * <p>Only the names matter for a header like {@code Authorization}: writing it at all would put the
 * secret key in the logs, so its value is replaced by {@code ***}.
 */
public final class Redactor {

    private static final Set<String> SENSITIVE = Set.of(
            "authorization",
            "proxy-authorization",
            "x-api-key",
            "api-key",
            "cookie",
            "set-cookie");

    private Redactor() {
    }

    /**
     * Returns the value, or {@code ***} when the header carries a secret.
     *
     * @param name  the header name
     * @param value the header value
     * @return the value, or {@code ***} when the header carries a secret
     */
    public static String headerValue(String name, String value) {
        if (name == null) {
            return value;
        }
        return SENSITIVE.contains(name.toLowerCase(Locale.ROOT)) ? "***" : value;
    }

    /**
     * Returns the same headers, with the sensitive values replaced.
     *
     * @param headers the headers to copy
     * @return the same headers, with the sensitive values replaced
     */
    public static Map<String, String> headers(Map<String, String> headers) {
        Map<String, String> out = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        headers.forEach((name, value) -> out.put(name, headerValue(name, value)));
        return out;
    }
}
