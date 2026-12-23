package co.nativia.passerelle.request;

import co.nativia.passerelle.config.PasserelleConfig;
import co.nativia.passerelle.http.HttpRequest;
import co.nativia.passerelle.util.Json;
import co.nativia.passerelle.util.Preconditions;
import co.nativia.passerelle.util.Urls;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Turns an {@link ApiRequest} into the {@link HttpRequest} that goes on the wire: it joins the base
 * URL and the path, encodes the query, sets the headers and writes the JSON body.
 *
 * <p>The headers the client relies on ({@code Accept}, {@code Authorization}, {@code User-Agent},
 * {@code Content-Type}, {@code Idempotency-Key}) cannot be overridden by
 * {@link PasserelleConfig#headers()}: the secret key stays where it belongs.
 */
public final class RequestFactory {

    /** What this client tells the server it is, so a server can tell which SDK called. */
    public static final String USER_AGENT = "passerelle-java/0.6.0";

    private static final Set<String> RESERVED =
            Set.of("authorization", "content-type", "accept", "user-agent", "idempotency-key",
                    "host", "connection", "content-length", "expect", "upgrade");

    private final PasserelleConfig config;

    /**
     * Creates the factory for one configuration.
     *
     * @param config where the server is, the key, the timeout and the extra headers
     */
    public RequestFactory(PasserelleConfig config) {
        this.config = Preconditions.requireNonNull(config, "config");
    }

    /**
     * Returns the HTTP request, ready for a {@link co.nativia.passerelle.http.Transport}.
     *
     * @param request the call to send
     * @return the HTTP request, ready for a {@link co.nativia.passerelle.http.Transport}
     */
    public HttpRequest build(ApiRequest request) {
        return build(request, true);
    }

    /**
     * Builds a call to a public endpoint: the same as {@link #build(ApiRequest)} without the
     * {@code Authorization} header, so a checkout page or a health check never carries the secret
     * key.
     *
     * @param request the call to send
     * @return the HTTP request, without the secret key
     */
    public HttpRequest buildPublic(ApiRequest request) {
        return build(request, false);
    }

    private HttpRequest build(ApiRequest request, boolean authenticated) {
        Preconditions.requireNonNull(request, "request");
        Map<String, String> headers = new LinkedHashMap<>();
        config.headers().forEach((name, value) -> {
            if (!RESERVED.contains(name.toLowerCase(Locale.ROOT))) {
                headers.put(name, value);
            }
        });
        headers.put("Accept", "application/json");
        if (authenticated) {
            headers.put("Authorization", "Bearer " + config.apiKey());
        }
        headers.put("User-Agent", USER_AGENT);
        if (request.idempotencyKey() != null) {
            headers.put("Idempotency-Key", request.idempotencyKey());
        }
        byte[] body = null;
        if (request.body() != null) {
            headers.put("Content-Type", "application/json");
            body = Json.write(withoutNulls(request.body())).getBytes(StandardCharsets.UTF_8);
        }
        return new HttpRequest(request.method(), uri(request), headers, body, config.requestTimeout());
    }

    private URI uri(ApiRequest request) {
        StringBuilder out = new StringBuilder(config.baseUrl()).append(request.path());
        String query = query(request.query());
        if (!query.isEmpty()) {
            out.append('?').append(query);
        }
        return URI.create(out.toString());
    }

    private static String query(Map<String, Object> query) {
        StringBuilder out = new StringBuilder();
        for (Map.Entry<String, Object> entry : query.entrySet()) {
            if (entry.getValue() == null) {
                continue;
            }
            if (out.length() > 0) {
                out.append('&');
            }
            out.append(Urls.encodeQueryValue(entry.getKey()));
            out.append('=');
            out.append(Urls.encodeQueryValue(String.valueOf(entry.getValue())));
        }
        return out.toString();
    }

    private static Map<String, Object> withoutNulls(Map<String, Object> body) {
        Map<String, Object> out = new LinkedHashMap<>();
        body.forEach((key, value) -> {
            if (value != null) {
                out.put(key, value);
            }
        });
        return out;
    }
}
