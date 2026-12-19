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

    private final int status;
    private final ErrorType type;
    private final String typeRaw;
    private final String param;
    private final ErrorCategory category;
    private final Map<String, Object> body;

    /**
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
     * @return the HTTP status
     */
    public int status() {
        return status;
    }

    /**
     * @return the type, or empty when the answer did not come from Passerelle, e.g. from a proxy
     */
    public Optional<ErrorType> type() {
        return Optional.ofNullable(type);
    }

    /**
     * @return the type as text, whether this client knows it or not, or {@code null}
     */
    public String typeId() {
        return type != null ? type.id() : typeRaw;
    }

    /**
     * @return the argument at fault, when there is one
     */
    public Optional<String> param() {
        return Optional.ofNullable(param);
    }

    /**
     * @return what kind of failure it is
     */
    public ErrorCategory category() {
        return category;
    }

    /**
     * @return whether trying the same call again, same key, can help
     */
    public boolean retryable() {
        return category.retryable();
    }

    /**
     * @return the parsed error body, empty when the answer carried none
     */
    public Map<String, Object> body() {
        return body;
    }
}
