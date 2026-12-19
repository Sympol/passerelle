package co.nativia.passerelle.request;

import co.nativia.passerelle.http.HttpMethod;
import co.nativia.passerelle.util.Preconditions;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * One call to the API, before it is turned into an HTTP request: the method, the path, the query
 * parameters, the body and the idempotency key.
 *
 * <p>Immutable. {@link RequestFactory} reads it to build the {@link co.nativia.passerelle.http.HttpRequest}
 * that goes on the wire.
 */
public final class ApiRequest {

    private final HttpMethod method;
    private final String path;
    private final Map<String, Object> query;
    private final Map<String, Object> body;
    private final String idempotencyKey;

    /**
     * Creates one API call, before it is turned into an HTTP request.
     *
     * @param method         the HTTP method, not {@code null}
     * @param path           the path, starting with {@code /}, not blank
     * @param query          the query parameters, copied, or {@code null} for none. A {@code null}
     *                       value is left out.
     * @param body           the body fields, copied, or {@code null} for none. A {@code null} value
     *                       is left out, the way the API expects.
     * @param idempotencyKey the key the call is sent with, or {@code null}
     * @throws IllegalArgumentException when the path or the key cannot be used
     */
    public ApiRequest(
            HttpMethod method,
            String path,
            Map<String, Object> query,
            Map<String, Object> body,
            String idempotencyKey) {
        this.method = Preconditions.requireNonNull(method, "method");
        this.path = requirePath(path);
        this.query = query == null ? Collections.emptyMap() : copy(query);
        this.body = body == null ? null : copy(body);
        this.idempotencyKey = idempotencyKey == null ? null : IdempotencyKeys.validate(idempotencyKey);
    }

    /**
     * Returns an empty, mutable map to build a body with.
     *
     * @return an empty, mutable map to build a body with
     */
    public static Map<String, Object> fields() {
        return new LinkedHashMap<>();
    }

    private static String requirePath(String path) {
        String value = Preconditions.requireNonBlank(path, "path");
        if (!value.startsWith("/")) {
            throw new IllegalArgumentException("path must start with '/', got " + value);
        }
        return value;
    }

    private static Map<String, Object> copy(Map<String, Object> fields) {
        return Collections.unmodifiableMap(new LinkedHashMap<>(fields));
    }

    /**
     * Returns the method.
     *
     * @return the method
     */
    public HttpMethod method() {
        return method;
    }

    /**
     * Returns the path, starting with {@code /}.
     *
     * @return the path, starting with {@code /}
     */
    public String path() {
        return path;
    }

    /**
     * Returns the query parameters, never {@code null}.
     *
     * @return the query parameters, never {@code null}
     */
    public Map<String, Object> query() {
        return query;
    }

    /**
     * Returns the body fields, or {@code null} when the call has no body.
     *
     * @return the body fields, or {@code null} when the call has no body
     */
    public Map<String, Object> body() {
        return body;
    }

    /**
     * Returns the idempotency key, or {@code null} when the call creates nothing.
     *
     * @return the idempotency key, or {@code null} when the call creates nothing
     */
    public String idempotencyKey() {
        return idempotencyKey;
    }
}
