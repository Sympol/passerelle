package co.nativia.passerelle.error;

/**
 * Passerelle did not answer: the connection was refused, cut, or took too long.
 *
 * <p>The call may exist all the same. Call again with the same arguments and the same
 * {@link #idempotencyKey()}: never with a new key.
 */
public final class NetworkException extends PasserelleException {

    private static final long serialVersionUID = 1L;

    /**
     * Creates the failure of a call that never got an answer, with its cause.
     *
     * @param message        what the connection did
     * @param idempotencyKey the key the call was sent with, or {@code null}
     * @param cause          the underlying failure
     */
    public NetworkException(String message, String idempotencyKey, Throwable cause) {
        super(message, idempotencyKey, cause);
    }

    /**
     * Creates the failure of a call that never got an answer.
     *
     * @param message        what the connection did
     * @param idempotencyKey the key the call was sent with, or {@code null}
     */
    public NetworkException(String message, String idempotencyKey) {
        super(message, idempotencyKey);
    }

    /**
     * Returns the category of this failure: always {@link ErrorCategory#NETWORK}.
     *
     * @return {@link ErrorCategory#NETWORK}
     */
    public ErrorCategory category() {
        return ErrorCategory.NETWORK;
    }

    /**
     * Says whether trying the same call again, with the same key, can help: it can.
     *
     * @return always {@code true}
     */
    public boolean retryable() {
        return category().retryable();
    }
}
