package co.nativia.passerelle.http;

import co.nativia.passerelle.util.Preconditions;

import java.net.URI;
import java.time.Duration;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * One HTTP call, ready to be sent: the method, the URI, the headers, the body and the timeout.
 *
 * <p>Immutable. Built by the request layer, sent by a {@link Transport}.
 */
public final class HttpRequest {

    private final HttpMethod method;
    private final URI uri;
    private final Map<String, String> headers;
    private final byte[] body;
    private final Duration timeout;

    /**
     * Creates an HTTP request from the given values.
     *
     * @param method  the method, not {@code null}
     * @param uri     the full URI, not {@code null}
     * @param headers the headers, copied
     * @param body    the body, copied, or {@code null}
     * @param timeout how long the call may take
     */
    public HttpRequest(HttpMethod method, URI uri, Map<String, String> headers, byte[] body, Duration timeout) {
        this.method = Preconditions.requireNonNull(method, "method");
        this.uri = Preconditions.requireNonNull(uri, "uri");
        this.headers = Collections.unmodifiableMap(new LinkedHashMap<>(Preconditions.requireNonNull(headers, "headers")));
        this.body = body == null ? null : body.clone();
        this.timeout = Preconditions.requirePositive(timeout, "timeout");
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
     * Returns the full URI.
     *
     * @return the full URI
     */
    public URI uri() {
        return uri;
    }

    /**
     * Returns the headers.
     *
     * @return the headers
     */
    public Map<String, String> headers() {
        return headers;
    }

    /**
     * Returns a copy of the body, or {@code null} when there is none.
     *
     * @return a copy of the body, or {@code null} when there is none
     */
    public byte[] body() {
        return body == null ? null : body.clone();
    }

    /**
     * Returns the timeout of the call.
     *
     * @return the timeout of the call
     */
    public Duration timeout() {
        return timeout;
    }
}
