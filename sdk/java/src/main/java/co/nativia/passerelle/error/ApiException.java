package co.nativia.passerelle.error;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/**
 * Passerelle refused the call, or something in front of it did.
 *
 * <p>Unlike {@link NetworkException}, the server answered: {@link #status()} and, when the body came
 * from Passerelle, {@link #type()} and {@link #param()} say why. {@link #category()} groups them, so
 * a caller can branch on {@code e.category()} once.
 */
public final class ApiException extends PasserelleException {

    private static final long serialVersionUID = 1L;

    /** The HTTP status of the refusal. */
    private final int status;

    /** The error type this client knows, or {@code null}. */
    private final ErrorType type;

    /** The error type as text, whether this client knows it or not. */
    private final String typeRaw;

    /** The argument at fault, or {@code null}. */
    private final String param;

    /** The category the refusal belongs to. */
    private final ErrorCategory category;

    /** The parsed error body. */
    private final Map<String, Object> body;

    /**
     * Creates the refusal of a call, from what the server answered.
     *
     * @param message        what happened, ready to be shown. Never holds the secret key.
     * @param status         the HTTP status
     * @param type           the type, when this client knows it
     * @param typeRaw        the type as text, for a value this client does not know
     * @param param          the argument at fault, when there is one
     * @param idempotencyKey the key the call was sent with, or {@code null}
     * @param body           the parsed error body, or empty when there was none
     */
    public ApiException(
            String message,
            int status,
            ErrorType type,
            String typeRaw,
            String param,
            String idempotencyKey,
            Map<String, Object> body) {
        super(message, idempotencyKey);
        this.status = status;
        this.type = type;
        this.typeRaw = typeRaw;
        this.param = param;
        this.category = ErrorCategory.classify(status, type);
        this.body = Collections.unmodifiableMap(new LinkedHashMap<>(body == null ? Collections.emptyMap() : body));
    }

    /**
     * Returns the HTTP status of the refusal.
     *
     * @return the HTTP status
     */
    public int status() {
        return status;
    }

    /**
     * Returns the error type when this client knows it.
     *
     * @return the type, or empty when the answer did not come from Passerelle, e.g. from a proxy
     */
    public Optional<ErrorType> type() {
        return Optional.ofNullable(type);
    }

    /**
     * Returns the error type as the text the API uses.
     *
     * @return the type as text, whether this client knows it or not, or {@code null}
     */
    public String typeId() {
        return type != null ? type.id() : typeRaw;
    }

    /**
     * Returns the argument at fault, when the API names one.
     *
     * @return the argument at fault, when there is one
     */
    public Optional<String> param() {
        return Optional.ofNullable(param);
    }

    /**
     * Returns the category this refusal belongs to.
     *
     * @return what kind of failure it is
     */
    public ErrorCategory category() {
        return category;
    }

    /**
     * Says whether another try of the same call, with the same key, can succeed.
     *
     * @return whether trying the same call again, same key, can help
     */
    public boolean retryable() {
        return category.retryable();
    }

    /**
     * Returns the parsed error body.
     *
     * @return the parsed error body, empty when the answer carried none
     */
    public Map<String, Object> body() {
        return body;
    }
}
