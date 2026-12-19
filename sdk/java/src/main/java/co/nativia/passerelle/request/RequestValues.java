package co.nativia.passerelle.request;

import co.nativia.passerelle.util.Preconditions;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

/** Checks and copies the values the request objects share. */
final class RequestValues {

    private static final Pattern CURRENCY = Pattern.compile("[A-Z]{3}");

    private RequestValues() {
    }

    /**
     * @param currency the currency code given by the caller
     * @return the same code, once checked
     */
    static String currency(String currency) {
        String value = Preconditions.requireNonBlank(currency, "currency");
        if (!CURRENCY.matcher(value).matches()) {
            throw new IllegalArgumentException(
                    "currency must be a three-letter ISO 4217 code in capitals, e.g. XAF, got " + value);
        }
        return value;
    }

    /**
     * Copies metadata, refusing values the API cannot carry.
     *
     * @param metadata the metadata given by the caller, not {@code null}
     * @return an unmodifiable copy, in insertion order
     */
    static Map<String, String> metadata(Map<String, String> metadata) {
        Preconditions.requireNonNull(metadata, "metadata");
        Map<String, String> copy = new LinkedHashMap<>();
        metadata.forEach((key, value) -> copy.put(
                Preconditions.requireNonBlank(key, "metadata key"),
                Preconditions.requireNonNull(value, "metadata value for " + key)));
        return Collections.unmodifiableMap(copy);
    }
}
