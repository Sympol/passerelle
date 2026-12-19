package co.nativia.passerelle.request;

import co.nativia.passerelle.util.Preconditions;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.OptionalLong;

/**
 * What a refund asks for: optionally an amount, a reason, metadata and an idempotency key.
 *
 * <p>Immutable. An empty request tells Passerelle to refund everything that is left to refund.
 * Build one with {@link #builder()}.
 */
public final class RefundRequest {

    private final Long amount;
    private final String reason;
    private final Map<String, String> metadata;
    private final String idempotencyKey;

    private RefundRequest(Builder builder) {
        this.amount = builder.amount;
        this.reason = builder.reason;
        this.metadata = builder.metadata;
        this.idempotencyKey = builder.idempotencyKey;
    }

    /**
     * Returns a builder with no amount, which refunds what is left.
     *
     * @return a builder with no amount, which refunds what is left
     */
    public static Builder builder() {
        return new Builder();
    }

    /**
     * Returns the amount in the currency's minor unit, or empty to refund what is left.
     *
     * @return the amount in the currency's minor unit, or empty to refund what is left
     */
    public OptionalLong amount() {
        return amount == null ? OptionalLong.empty() : OptionalLong.of(amount);
    }

    /**
     * Returns the reason shown to the customer by some operators, when there is one.
     *
     * @return the reason shown to the customer by some operators, when there is one
     */
    public Optional<String> reason() {
        return Optional.ofNullable(reason);
    }

    /**
     * Returns the text values returned as is, never {@code null}.
     *
     * @return the text values returned as is, never {@code null}
     */
    public Map<String, String> metadata() {
        return metadata;
    }

    /**
     * Returns the idempotency key the call will be sent with, or empty when the client makes one.
     *
     * @return the idempotency key the call will be sent with, or empty when the client makes one
     */
    public Optional<String> idempotencyKey() {
        return Optional.ofNullable(idempotencyKey);
    }

    /**
     * The JSON object this request sends. Fields that are not set are left out; an empty request
     * sends {@code {}}.
     *
     * @return a fresh, mutable map of the fields
     */
    public Map<String, Object> toFields() {
        Map<String, Object> fields = new LinkedHashMap<>();
        if (amount != null) {
            fields.put("amount", amount);
        }
        if (reason != null) {
            fields.put("reason", reason);
        }
        if (!metadata.isEmpty()) {
            fields.put("metadata", metadata);
        }
        return fields;
    }

    /**
     * Returns a builder holding the same values, to change one of them.
     *
     * @return a builder holding the same values, to change one of them
     */
    public Builder toBuilder() {
        return new Builder(this);
    }

    /**
     * Returns a copy of this request with that key.
     *
     * @param key the idempotency key to send the same call with, e.g. the one on a
     *            {@link co.nativia.passerelle.error.NetworkException}
     * @return a copy of this request with that key
     */
    public RefundRequest withIdempotencyKey(String key) {
        return toBuilder().idempotencyKey(key).build();
    }

    @Override
    public boolean equals(Object other) {
        if (this == other) {
            return true;
        }
        if (!(other instanceof RefundRequest)) {
            return false;
        }
        RefundRequest that = (RefundRequest) other;
        return Objects.equals(amount, that.amount)
                && Objects.equals(reason, that.reason)
                && metadata.equals(that.metadata)
                && Objects.equals(idempotencyKey, that.idempotencyKey);
    }

    @Override
    public int hashCode() {
        return Objects.hash(amount, reason, metadata, idempotencyKey);
    }

    @Override
    public String toString() {
        return "RefundRequest{amount=" + amount + ", reason=" + reason + ", metadata=" + metadata
                + ", idempotencyKey=" + idempotencyKey + '}';
    }

    /** Builds a {@link RefundRequest}. */
    public static final class Builder {

        private Long amount;
        private String reason;
        private Map<String, String> metadata = Collections.emptyMap();
        private String idempotencyKey;

        private Builder() {
        }

        private Builder(RefundRequest source) {
            this.amount = source.amount;
            this.reason = source.reason;
            this.metadata = source.metadata;
            this.idempotencyKey = source.idempotencyKey;
        }

        /**
         * Sets the amount to refund in the currency's minor unit, at least 1.
         *
         * @param amount the amount to refund in the currency's minor unit, at least 1
         * @return this builder
         * @throws IllegalArgumentException when the amount is not strictly positive
         */
        public Builder amount(long amount) {
            this.amount = Preconditions.requirePositive(amount, "amount");
            return this;
        }

        /**
         * Sets the reason shown to the customer by some operators; {@code null} removes it.
         *
         * @param reason the reason shown to the customer by some operators; {@code null} removes it
         * @return this builder
         * @throws IllegalArgumentException when it is blank
         */
        public Builder reason(String reason) {
            this.reason = reason == null ? null : Preconditions.requireNonBlank(reason, "reason");
            return this;
        }

        /**
         * Sets the metadata returned as is; empty means none.
         *
         * @param metadata text values returned as is, not {@code null}; empty means none
         * @return this builder
         * @throws IllegalArgumentException when a key is blank or a value is {@code null}
         */
        public Builder metadata(Map<String, String> metadata) {
            this.metadata = RequestValues.metadata(metadata);
            return this;
        }

        /**
         * Sets the key the call is sent with; {@code null} lets the client make a random one for each call.
         *
         * @param idempotencyKey the key the call is sent with; {@code null} lets the client make a
         *                       random one for each call
         * @return this builder
         * @throws IllegalArgumentException when the key is not 1 to 255 printable ASCII characters
         */
        public Builder idempotencyKey(String idempotencyKey) {
            this.idempotencyKey = idempotencyKey == null ? null : IdempotencyKeys.validate(idempotencyKey);
            return this;
        }

        /**
         * Returns the request.
         *
         * @return the request
         */
        public RefundRequest build() {
            return new RefundRequest(this);
        }
    }
}
