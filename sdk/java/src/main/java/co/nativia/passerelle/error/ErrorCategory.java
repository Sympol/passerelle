package co.nativia.passerelle.error;

/**
 * What kind of failure a call hit, so a caller can branch once instead of matching HTTP codes.
 *
 * <p>Comes from {@link #classify(int, ErrorType)}, which reads the status and, when it is there,
 * the type of the error body.
 */
public enum ErrorCategory {

    /**
     * No answer, or not in time. The call may exist: try it again with the same key. This is the
     * category of every {@link NetworkException}.
     */
    NETWORK("the server did not answer", true),

    /** The key is wrong, or missing. Fix the configuration, do not retry. */
    AUTHENTICATION("the secret key was refused", false),

    /** Something in the call is wrong. Fix it, do not retry. */
    VALIDATION("the call was refused", false),

    /** Nothing of that id. */
    NOT_FOUND("nothing of that id", false),

    /** The same key was used with other arguments, or the first call is still running. */
    CONFLICT("that key is already in use, or the first call is still running", false),

    /** The operator failed, or could not be reached. Nothing was created: try later, or offer another. */
    OPERATOR("the operator could not be reached", true),

    /**
     * An error in Passerelle, or in a proxy in front of it, or a 429 asking you to slow down. The
     * call may exist: try again with the same key, with a backoff.
     */
    SERVER("the server failed", true),

    /** A refusal the client does not know how to place. */
    CLIENT("the call was refused", false),

    /** The client could not tell what happened. */
    UNKNOWN("something the client could not place", false);

    private final String advice;
    private final boolean retryable;

    ErrorCategory(String advice, boolean retryable) {
        this.advice = advice;
        this.retryable = retryable;
    }

    /**
     * Returns a short line a human can read about this failure.
     *
     * @return a short line a human can read about what happened
     */
    public String advice() {
        return advice;
    }

    /**
     * Says whether trying the same call again can help.
     *
     * @return whether trying the same call again, same key, can help
     */
    public boolean retryable() {
        return retryable;
    }

    /**
     * Groups a refusal by its type when the API named one, and by its HTTP status otherwise.
     *
     * @param status the HTTP status
     * @param type   the type from the error body, or {@code null} when there is none
     * @return the category
     */
    public static ErrorCategory classify(int status, ErrorType type) {
        if (type != null) {
            switch (type) {
                case AUTHENTICATION_ERROR:
                    return AUTHENTICATION;
                case INVALID_REQUEST:
                case OPERATOR_NOT_SUPPORTED:
                    return VALIDATION;
                case NOT_FOUND:
                    return NOT_FOUND;
                case IDEMPOTENCY_CONFLICT:
                    return CONFLICT;
                case OPERATOR_ERROR:
                    return OPERATOR;
                default:
                    break;
            }
        }
        if (status == 401 || status == 403) {
            return AUTHENTICATION;
        }
        if (status == 404) {
            return NOT_FOUND;
        }
        if (status == 409) {
            return CONFLICT;
        }
        if (status == 400 || status == 422) {
            return VALIDATION;
        }
        if (status == 429) {
            return SERVER;
        }
        if (status >= 500) {
            return SERVER;
        }
        if (status >= 400) {
            return CLIENT;
        }
        return UNKNOWN;
    }
}
