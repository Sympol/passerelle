package co.nativia.passerelle.request;

import co.nativia.passerelle.config.RetryPolicy;
import co.nativia.passerelle.error.NetworkException;
import co.nativia.passerelle.http.HttpRequest;
import co.nativia.passerelle.http.HttpResponse;
import co.nativia.passerelle.http.Transport;
import co.nativia.passerelle.util.Preconditions;

import java.util.Random;

/**
 * Sends one call, and tries it again when the {@link RetryPolicy} says so.
 *
 * <p>Trying again is safe here: every call that creates something carries an idempotency key, so a
 * second try never pays twice. A lost connection and a 5xx or 429 answer are what
 * {@link RetryPolicy#standard()} retries.
 */
public final class Retrier {

    private final RetryPolicy policy;
    private final Random random;
    private final Sleeper sleeper;

    /**
     * Creates a retrier with a fresh Random and the real sleeper.
     *
     * @param policy what to retry
     */
    public Retrier(RetryPolicy policy) {
        this(policy, new Random(), Sleeper.REAL);
    }

    /**
     * Creates a retrier with the given source of jitter and way of waiting.
     *
     * @param policy  what to retry
     * @param random  the source of jitter
     * @param sleeper how the client waits, the real one outside a test
     */
    public Retrier(RetryPolicy policy, Random random, Sleeper sleeper) {
        this.policy = Preconditions.requireNonNull(policy, "policy");
        this.random = Preconditions.requireNonNull(random, "random");
        this.sleeper = Preconditions.requireNonNull(sleeper, "sleeper");
    }

    /**
     * Sends the request, trying again as often as the policy allows.
     *
     * @param transport      where the call goes
     * @param request        what to send
     * @param idempotencyKey the key to carry on a failure, or {@code null}
     * @return what the server answered, on a status the policy does not retry
     * @throws NetworkException when every attempt lost the connection. The key is on it.
     */
    public HttpResponse send(Transport transport, HttpRequest request, String idempotencyKey) throws NetworkException {
        Preconditions.requireNonNull(transport, "transport");
        Preconditions.requireNonNull(request, "request");
        int attempts = policy.maxAttempts();
        for (int attempt = 1; ; attempt++) {
            if (attempt > 1) {
                try {
                    sleeper.sleep(policy.backoff(attempt - 1, random));
                } catch (NetworkException interrupted) {
                    throw withKey(interrupted, idempotencyKey);
                }
            }
            try {
                HttpResponse response = transport.send(request);
                if (attempt >= attempts || !policy.retryOnStatus(response.status())) {
                    return response;
                }
            } catch (NetworkException unreachable) {
                if (attempt >= attempts || !policy.retryOnNetwork()) {
                    throw withKey(unreachable, idempotencyKey);
                }
            }
        }
    }

    private static NetworkException withKey(NetworkException failure, String idempotencyKey) {
        if (idempotencyKey == null || idempotencyKey.equals(failure.idempotencyKey())) {
            return failure;
        }
        return new NetworkException(failure.getMessage(), idempotencyKey, failure);
    }
}
