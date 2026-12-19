package co.nativia.passerelle.http;

import co.nativia.passerelle.error.NetworkException;
import co.nativia.passerelle.util.Preconditions;

import java.io.IOException;
import java.net.http.HttpClient;
import java.time.Duration;

/**
 * Sends the calls with the JDK's own {@link HttpClient}.
 *
 * <p>It reuses one client, so its connection pool is shared across every call: a second call to the
 * same host rides the connection the first one opened. Redirects are never followed, so the secret
 * key cannot be sent elsewhere by a 3xx answer.
 */
public final class JdkHttpTransport implements Transport {

    private final HttpClient client;

    /** Builds a client with a five second connect timeout. */
    public JdkHttpTransport() {
        this(Duration.ofSeconds(5));
    }

    /**
     * Creates a transport whose client opens connections within the given timeout.
     *
     * @param connectTimeout how long opening a connection may take
     */
    public JdkHttpTransport(Duration connectTimeout) {
        this(HttpClient.newBuilder()
                .connectTimeout(Preconditions.requirePositive(connectTimeout, "connectTimeout"))
                .followRedirects(HttpClient.Redirect.NEVER)
                .build());
    }

    /**
     * Creates a transport around a client you tuned yourself.
     *
     * <p>The client is used as it is: keep {@code Redirect.NEVER} on it, the way the other
     * constructors do, unless you accept that a 3xx sends the secret key to another host.
     *
     * @param client a client you tuned yourself, e.g. with your own executor or proxy
     */
    public JdkHttpTransport(HttpClient client) {
        this.client = Preconditions.requireNonNull(client, "client");
    }

    @Override
    public HttpResponse send(HttpRequest request) throws NetworkException {
        Preconditions.requireNonNull(request, "request");
        java.net.http.HttpRequest.Builder builder = java.net.http.HttpRequest.newBuilder(request.uri())
                .timeout(request.timeout())
                .method(request.method().name(), bodyOf(request));
        request.headers().forEach(builder::header);
        try {
            java.net.http.HttpResponse<byte[]> answer =
                    client.send(builder.build(), java.net.http.HttpResponse.BodyHandlers.ofByteArray());
            return new HttpResponse(answer.statusCode(), answer.headers().map(), answer.body());
        } catch (IOException unreachable) {
            String reason = unreachable.getMessage() == null
                    ? unreachable.getClass().getSimpleName()
                    : unreachable.getMessage();
            throw new NetworkException(
                    request.method() + " " + request.uri() + ": " + reason, null, unreachable);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new NetworkException(
                    request.method() + " " + request.uri() + ": interrupted", null, interrupted);
        }
    }

    private static java.net.http.HttpRequest.BodyPublisher bodyOf(HttpRequest request) {
        byte[] body = request.body();
        return body == null
                ? java.net.http.HttpRequest.BodyPublishers.noBody()
                : java.net.http.HttpRequest.BodyPublishers.ofByteArray(body);
    }
}
