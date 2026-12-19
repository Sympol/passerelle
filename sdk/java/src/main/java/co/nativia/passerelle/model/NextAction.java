package co.nativia.passerelle.model;

import co.nativia.passerelle.util.Json;
import co.nativia.passerelle.util.Preconditions;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * What the customer must do next, when the operator needs a page or an app: Wave, and Orange Money
 * Web Payment, send one.
 *
 * <p>Immutable. Send the customer to {@link #url()}, then wait for the webhook that tells the final
 * status: a page the customer closed means nothing.
 */
public final class NextAction {

    private final String type;
    private final String url;
    private final Map<String, Object> raw;

    private NextAction(String type, String url, Map<String, Object> raw) {
        this.type = type;
        this.url = url;
        this.raw = Collections.unmodifiableMap(new LinkedHashMap<>(raw));
    }

    /**
     * Returns the next action.
     *
     * @param data the JSON object the API sent
     * @return the next action
     * @throws co.nativia.passerelle.util.JsonException when a field the API always sends is missing
     */
    public static NextAction fromMap(Map<String, Object> data) {
        Preconditions.requireNonNull(data, "data");
        return new NextAction(
                Json.requireString(data, "type"),
                Json.requireString(data, "url"),
                data);
    }

    /**
     * Returns how the customer acts, e.g. {@code redirect}.
     *
     * @return how the customer acts, e.g. {@code redirect}
     */
    public String type() {
        return type;
    }

    /**
     * Returns the page to send the customer to.
     *
     * @return the page to send the customer to
     */
    public String url() {
        return url;
    }

    /**
     * Returns the JSON Passerelle sent, to pass on to your app. Holds any field newer than this version of
     * the client.
     *
     * @return the JSON Passerelle sent, to pass on to your app. Holds any field newer than this
     *         version of the client.
     */
    public Map<String, Object> raw() {
        return raw;
    }

    @Override
    public boolean equals(Object other) {
        return other instanceof NextAction && raw.equals(((NextAction) other).raw);
    }

    @Override
    public int hashCode() {
        return raw.hashCode();
    }

    @Override
    public String toString() {
        return "NextAction" + raw;
    }
}
