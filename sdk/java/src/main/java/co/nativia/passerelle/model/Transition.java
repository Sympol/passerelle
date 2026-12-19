package co.nativia.passerelle.model;

import co.nativia.passerelle.util.Dates;
import co.nativia.passerelle.util.Json;
import co.nativia.passerelle.util.JsonException;
import co.nativia.passerelle.util.Preconditions;

import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/**
 * One line of a transaction's history. Append only, never edited.
 *
 * <p>Immutable.
 */
public final class Transition {

    private final String id;
    private final String transactionId;
    private final String accountId;
    private final EnumValue<Status> from;
    private final EnumValue<Status> to;
    private final EnumValue<TransitionSource> source;
    private final EnumValue<FailureCode> failureCode;
    private final Instant createdAt;
    private final Map<String, Object> raw;

    private Transition(
            String id,
            String transactionId,
            String accountId,
            EnumValue<Status> from,
            EnumValue<Status> to,
            EnumValue<TransitionSource> source,
            EnumValue<FailureCode> failureCode,
            Instant createdAt,
            Map<String, Object> raw) {
        this.id = id;
        this.transactionId = transactionId;
        this.accountId = accountId;
        this.from = from;
        this.to = to;
        this.source = source;
        this.failureCode = failureCode;
        this.createdAt = createdAt;
        this.raw = Collections.unmodifiableMap(new LinkedHashMap<>(raw));
    }

    /**
     * Returns the transition.
     *
     * @param data the JSON object the API sent
     * @return the transition
     * @throws JsonException when a field the API always sends is missing
     */
    public static Transition fromMap(Map<String, Object> data) {
        Preconditions.requireNonNull(data, "data");
        return new Transition(
                Json.requireString(data, "id"),
                Json.requireString(data, "transaction_id"),
                Json.requireString(data, "account_id"),
                EnumValue.parseOrNull(Status.class, Json.str(data, "from")),
                EnumValue.parse(Status.class, Json.requireString(data, "to")),
                EnumValue.parse(TransitionSource.class, Json.requireString(data, "source")),
                EnumValue.parseOrNull(FailureCode.class, Json.str(data, "failure_code")),
                Dates.parse(Json.requireString(data, "created_at")),
                data);
    }

    /**
     * Returns the transition id.
     *
     * @return the transition id
     */
    public String id() {
        return id;
    }

    /**
     * Returns the transaction this line belongs to.
     *
     * @return the transaction this line belongs to
     */
    public String transactionId() {
        return transactionId;
    }

    /**
     * Returns the merchant account that owns the transaction.
     *
     * @return the merchant account that owns the transaction
     */
    public String accountId() {
        return accountId;
    }

    /**
     * Returns the status it moved from, empty on the creation line.
     *
     * @return the status it moved from, empty on the creation line
     */
    public Optional<EnumValue<Status>> from() {
        return Optional.ofNullable(from);
    }

    /**
     * Returns the status it moved to.
     *
     * @return the status it moved to
     */
    public EnumValue<Status> to() {
        return to;
    }

    /**
     * Returns what caused the change.
     *
     * @return what caused the change
     */
    public EnumValue<TransitionSource> source() {
        return source;
    }

    /**
     * Returns why it failed, empty when this line is not a failure.
     *
     * @return why it failed, empty when this line is not a failure
     */
    public Optional<EnumValue<FailureCode>> failureCode() {
        return Optional.ofNullable(failureCode);
    }

    /**
     * Returns when the change happened.
     *
     * @return when the change happened
     */
    public Instant createdAt() {
        return createdAt;
    }

    /**
     * Returns the JSON Passerelle sent, to pass on to your app.
     *
     * @return the JSON Passerelle sent, to pass on to your app
     */
    public Map<String, Object> raw() {
        return raw;
    }

    @Override
    public boolean equals(Object other) {
        return other instanceof Transition && raw.equals(((Transition) other).raw);
    }

    @Override
    public int hashCode() {
        return raw.hashCode();
    }

    @Override
    public String toString() {
        return "Transition" + raw;
    }
}
