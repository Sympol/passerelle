package co.nativia.passerelle.config;

import co.nativia.passerelle.logging.NoopLogger;
import co.nativia.passerelle.logging.PasserelleLogger;
import co.nativia.passerelle.util.Preconditions;

import java.net.URI;
import java.net.URISyntaxException;
import java.time.Duration;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Everything a {@link co.nativia.passerelle.Passerelle} client needs: where the server is, the
 * secret key, the timeouts, the retry policy and the logger.
 *
 * <p>Immutable. Build it once and share it, or hand a client the two arguments it usually needs.
 */
public final class PasserelleConfig {

    private static final Pattern HEADER_NAME = Pattern.compile("[!#$%&'*+.^_`|~0-9A-Za-z-]+");

    private final String baseUrl;
    private final URI baseUri;
    private final String apiKey;
    private final Duration connectTimeout;
    private final Duration requestTimeout;
    private final RetryPolicy retryPolicy;
    private final PasserelleLogger logger;
    private final Map<String, String> headers;

    private PasserelleConfig(Builder builder) {
        this.baseUrl = normalize(builder.url);
        this.baseUri = parse(this.baseUrl);
        this.apiKey = Preconditions.requireNonBlank(builder.apiKey, "apiKey");
        this.connectTimeout = builder.connectTimeout;
        this.requestTimeout = builder.requestTimeout;
        this.retryPolicy = builder.retryPolicy;
        this.logger = builder.logger;
        this.headers = Collections.unmodifiableMap(new LinkedHashMap<>(builder.headers));
    }

    /**
     * Returns a builder holding those two, everything else at its default.
     *
     * @param url    your Passerelle server, e.g. {@code https://pay.myshop.cm}, not blank
     * @param apiKey its secret key, not blank
     * @return a builder holding those two, everything else at its default
     */
    public static Builder builder(String url, String apiKey) {
        return new Builder(url, apiKey);
    }

    /**
     * Returns the base URL, without a trailing slash.
     *
     * @return the base URL, without a trailing slash
     */
    public String baseUrl() {
        return baseUrl;
    }

    /**
     * Returns the base URL as a URI.
     *
     * @return the base URL as a URI
     */
    public URI baseUri() {
        return baseUri;
    }

    /**
     * Returns the secret key. Never log it, never send it to a browser.
     *
     * @return the secret key. Never log it, never send it to a browser.
     */
    public String apiKey() {
        return apiKey;
    }

    /**
     * Returns how long a connection may take to open.
     *
     * @return how long a connection may take to open
     */
    public Duration connectTimeout() {
        return connectTimeout;
    }

    /**
     * Returns how long a whole call may take. A payment waits for the operator, so this is generous by
     * default.
     *
     * @return how long a whole call may take. A payment waits for the operator, so this is generous
     *         by default.
     */
    public Duration requestTimeout() {
        return requestTimeout;
    }

    /**
     * Returns the retry policy, {@link RetryPolicy#none()} by default.
     *
     * @return the retry policy, {@link RetryPolicy#none()} by default
     */
    public RetryPolicy retryPolicy() {
        return retryPolicy;
    }

    /**
     * Returns where the client writes what it does, {@link NoopLogger#INSTANCE} by default.
     *
     * @return where the client writes what it does, {@link NoopLogger#INSTANCE} by default
     */
    public PasserelleLogger logger() {
        return logger;
    }

    /**
     * The headers every call carries, on top of the ones the client sets itself.
     *
     * <p>Useful behind a proxy that wants its own header, or to add a tracing id. Cannot override
     * {@code Authorization}, {@code Content-Type}, {@code Accept}, {@code User-Agent} or
     * {@code Idempotency-Key}: those are the client's. Headers the JDK HTTP client manages itself
     * ({@code Host}, {@code Connection}, {@code Content-Length}, {@code Expect}, {@code Upgrade})
     * are left out too.
     *
     * @return the extra headers, in insertion order, empty by default
     */
    public Map<String, String> headers() {
        return headers;
    }

    private static String normalize(String url) {
        String trimmed = Preconditions.requireNonBlank(url, "url").trim();
        while (trimmed.endsWith("/")) {
            trimmed = trimmed.substring(0, trimmed.length() - 1);
        }
        if (trimmed.isEmpty()) {
            throw new IllegalArgumentException("url must not be blank");
        }
        return trimmed;
    }

    private static URI parse(String url) {
        URI uri;
        try {
            uri = new URI(url);
        } catch (URISyntaxException malformed) {
            throw new IllegalArgumentException("url is not a valid URI: " + url, malformed);
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if (!scheme.equals("http") && !scheme.equals("https")) {
            throw new IllegalArgumentException("url must be http or https, got " + url);
        }
        if (uri.getHost() == null || uri.getHost().isEmpty()) {
            throw new IllegalArgumentException("url has no host: " + url);
        }
        if (uri.getRawQuery() != null || uri.getRawFragment() != null) {
            throw new IllegalArgumentException("url must not carry a query or a fragment: " + url);
        }
        return uri;
    }

    /** Builds a {@link PasserelleConfig}. */
    public static final class Builder {

        private final String url;
        private final String apiKey;
        private Duration connectTimeout = Duration.ofSeconds(5);
        private Duration requestTimeout = Duration.ofSeconds(30);
        private RetryPolicy retryPolicy = RetryPolicy.none();
        private PasserelleLogger logger = NoopLogger.INSTANCE;
        private final Map<String, String> headers = new LinkedHashMap<>();

        private Builder(String url, String apiKey) {
            this.url = url;
            this.apiKey = apiKey;
        }

        /**
         * Sets how long a connection may take to open.
         *
         * @param connectTimeout how long a connection may take to open
         * @return this builder
         */
        public Builder connectTimeout(Duration connectTimeout) {
            this.connectTimeout = Preconditions.requirePositive(connectTimeout, "connectTimeout");
            return this;
        }

        /**
         * Sets how long a whole call may take.
         *
         * @param requestTimeout how long a whole call may take
         * @return this builder
         */
        public Builder requestTimeout(Duration requestTimeout) {
            this.requestTimeout = Preconditions.requirePositive(requestTimeout, "requestTimeout");
            return this;
        }

        /**
         * Sets what to do when a call fails.
         *
         * @param retryPolicy what to do when a call fails
         * @return this builder
         */
        public Builder retryPolicy(RetryPolicy retryPolicy) {
            this.retryPolicy = Preconditions.requireNonNull(retryPolicy, "retryPolicy");
            return this;
        }

        /**
         * Sets where to write what the client does.
         *
         * @param logger where to write what the client does
         * @return this builder
         */
        public Builder logger(PasserelleLogger logger) {
            this.logger = Preconditions.requireNonNull(logger, "logger");
            return this;
        }

        /**
         * Adds a header every call will carry, e.g. a tracing id or one your proxy asks for.
         *
         * @param name  the header name, not blank
         * @param value the header value, not blank
         * @return this builder
         */
        public Builder header(String name, String value) {
            String headerName = Preconditions.requireNonBlank(name, "name");
            if (!HEADER_NAME.matcher(headerName).matches()) {
                throw new IllegalArgumentException("header name is not a valid HTTP token: " + name);
            }
            String headerValue = Preconditions.requireNonBlank(value, "value");
            for (int i = 0; i < headerValue.length(); i++) {
                char c = headerValue.charAt(i);
                if ((c < 0x20 && c != '\t') || c == 0x7f) {
                    throw new IllegalArgumentException("header value must not contain control characters");
                }
            }
            headers.put(headerName, headerValue);
            return this;
        }

        /**
         * Returns the configuration.
         *
         * @return the configuration
         * @throws IllegalArgumentException when the URL or the key cannot be used
         */
        public PasserelleConfig build() {
            return new PasserelleConfig(this);
        }
    }
}
