package co.nativia.passerelle.http;

import co.nativia.passerelle.error.NetworkException;

/**
 * Sends an {@link HttpRequest} and brings back an {@link HttpResponse}.
 *
 * <p>The client goes through this interface, so a test can answer in place of a server, and a
 * project that already has an HTTP stack can plug it in. {@link JdkHttpTransport} is the default,
 * built on the JDK's own {@link java.net.http.HttpClient}.
 */
@FunctionalInterface
public interface Transport {

    /**
     * Sends the call.
     *
     * @param request what to send
     * @return what the server answered
     * @throws NetworkException when no answer came back: refused, cut, or too slow
     */
    HttpResponse send(HttpRequest request) throws NetworkException;
}
