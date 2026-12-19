package co.nativia.passerelle.error;

import co.nativia.passerelle.util.Identified;

import java.util.Optional;

/**
 * Why Passerelle refused a call, as the error body names it.
 *
 * <p>A newer server can send a value this client does not know. It is kept as text on
 * {@link ApiException#typeId()} rather than lost.
 */
public enum ErrorType implements Identified {

    /** Something in the call does not make sense. {@link ApiException#param()} names it. */
    INVALID_REQUEST("invalid_request"),

    /** The secret key is missing, or not the one of this server. */
    AUTHENTICATION_ERROR("authentication_error"),

    /** Nothing of that id. */
    NOT_FOUND("not_found"),

    /** That key was used with other arguments, or the first call is still running. */
    IDEMPOTENCY_CONFLICT("idempotency_conflict"),

    /** This server cannot reach that operator. */
    OPERATOR_NOT_SUPPORTED("operator_not_supported"),

    /** The operator was asked, and failed, or could not be reached. */
    OPERATOR_ERROR("operator_error");

    private final String id;

    ErrorType(String id) {
        this.id = id;
    }

    @Override
    public String id() {
        return id;
    }

    /**
     * Reads the error type the API names.
     *
     * @param id the text the API uses
     * @return the type, or empty when this client does not know that value
     */
    public static Optional<ErrorType> parse(String id) {
        if (id == null) {
            return Optional.empty();
        }
        for (ErrorType type : values()) {
            if (type.id.equals(id)) {
                return Optional.of(type);
            }
        }
        return Optional.empty();
    }
}
