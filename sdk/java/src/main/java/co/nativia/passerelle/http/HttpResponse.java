package co.nativia.passerelle.http;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * What the server answered: the status, the headers and the body.
 *
 * <p>Immutable. A {@link Transport} hands one back, the response layer reads it.
 */
public final class HttpResponse {

    private final int status;
    private final Map<String, List<String>> headers;
    private final byte[] body;

    /**
     * Creates an HTTP answer from the given values.
     *
     * @param status  the HTTP status
     * @param headers the headers
     * @param body    the body, or {@code null}
     */
    public HttpResponse(int status, Map<String, List<String>> headers, byte[] body) {
        this.status = status;
        Map<String, List<String>> copy = new LinkedHashMap<>();
        if (headers != null) {
            headers.forEach((name, values) -> copy.put(
                    name,
                    values == null
                            ? Collections.emptyList()
                            : Collections.unmodifiableList(new ArrayList<>(values))));
        }
        this.headers = Collections.unmodifiableMap(copy);
        this.body = body == null ? new byte[0] : body.clone();
    }

    /**
     * Returns the HTTP status.
     *
     * @return the HTTP status
     */
    public int status() {
        return status;
    }

    /**
     * Returns the headers.
     *
     * @return the headers
     */
    public Map<String, List<String>> headers() {
        return headers;
    }

    /**
     * Reads the first value of a header, whatever the case of its name.
     *
     * @param name the header name, not {@code null}
     * @return the first value, or empty when the answer did not carry that header
     */
    public Optional<String> header(String name) {
        for (Map.Entry<String, List<String>> entry : headers.entrySet()) {
            if (entry.getKey().equalsIgnoreCase(name) && !entry.getValue().isEmpty()) {
                return Optional.ofNullable(entry.getValue().get(0));
            }
        }
        return Optional.empty();
    }

    /**
     * Returns a copy of the body, empty when there was none.
     *
     * @return a copy of the body, empty when there was none
     */
    public byte[] body() {
        return body.clone();
    }
}
