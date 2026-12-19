package co.nativia.passerelle.error;

/**
 * A call that did not go through.
 *
 * <p>When the call creates something (a payment, a payout, a refund), it carries the idempotency
 * key it was sent with: call again with the same arguments and the same key, and nothing is paid
 * twice. {@link #idempotencyKey()} is {@code null} on the calls that do not create anything.
 */
public class PasserelleException extends Exception {

    private static final long serialVersionUID = 1L;

    /** The key the failed call was sent with, or {@code null} when it creates nothing. */
    private final String idempotencyKey;

    /**
     * Creates the failure of a call that did not go through.
     *
     * @param message        what happened. Never holds the secret key.
     * @param idempotencyKey the key the call was sent with, or {@code null}
     */
    public PasserelleException(String message, String idempotencyKey) {
        super(message);
        this.idempotencyKey = idempotencyKey;
    }

    /**
     * Creates the failure of a call that did not go through, with its cause.
     *
     * @param message        what happened. Never holds the secret key.
     * @param idempotencyKey the key the call was sent with, or {@code null}
     * @param cause          what the client was doing when it failed
     */
    public PasserelleException(String message, String idempotencyKey, Throwable cause) {
        super(message, cause);
        this.idempotencyKey = idempotencyKey;
    }

    /**
     * Returns the idempotency key the failed call was sent with.
     *
     * @return the key the call was sent with, or {@code null} when the call creates nothing
     */
    public String idempotencyKey() {
        return idempotencyKey;
    }
}
