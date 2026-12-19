package co.nativia.passerelle.request;

import co.nativia.passerelle.model.Operator;
import co.nativia.passerelle.util.Preconditions;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

/**
 * What a payment or a payout asks for: the amount, the currency, the phone, and optionally the
 * operator, a reference, a description, metadata and an idempotency key.
 *
 * <p>Immutable and checked before it reaches the network: the amount is at least 1, the currency is
 * a three-letter ISO 4217 code in capitals and the phone is not blank. Build one with
 * {@link #builder(long, String, String)}.
 *
 * <pre>{@code
 * TransactionRequest request = TransactionRequest.builder(15000, "XAF", "+237670000000")
 *         .operator(Operator.MTN_MOMO)
 *         .reference("CMD-1042")
 *         .idempotencyKey("CMD-1042-1")
 *         .build();
 * }</pre>
 */
public final class TransactionRequest {

    private final long amount;
    private final String currency;
    private final String phone;
    private final Operator operator;
    private final String reference;
    private final String description;
    private final Map<String, String> metadata;
    private final String idempotencyKey;

    private TransactionRequest(Builder builder) {
        this.amount = builder.amount;
        this.currency = builder.currency;
        this.phone = builder.phone;
        this.operator = builder.operator;
        this.reference = builder.reference;
        this.description = builder.description;
        this.metadata = builder.metadata;
        this.idempotencyKey = builder.idempotencyKey;
    }

    /**
     * Returns a builder holding those three required values.
     *
     * @param amount   the amount in the currency's minor unit, at least 1
     * @param currency a three-letter ISO 4217 code in capitals, e.g. {@code XAF}
     * @param phone    the customer's phone number, in international format
     * @return a builder holding those three required values
     * @throws IllegalArgumentException when one of them cannot be sent
     */
    public static Builder builder(long amount, String currency, String phone) {
        return new Builder(amount, currency, phone);
    }

    /**
     * Returns the amount, in the currency's minor unit.
     *
     * @return the amount, in the currency's minor unit
     */
    public long amount() {
        return amount;
    }

    /**
     * Returns the ISO 4217 currency code.
     *
     * @return the ISO 4217 currency code
     */
    public String currency() {
        return currency;
    }

    /**
     * Returns the customer's phone number.
     *
     * @return the customer's phone number
     */
    public String phone() {
        return phone;
    }

    /**
     * Returns the operator, or empty when the server guesses it from the number.
     *
     * @return the operator, or empty when the server guesses it from the number
     */
    public Optional<Operator> operator() {
        return Optional.ofNullable(operator);
    }

    /**
     * Returns your order or invoice id, when you gave one.
     *
     * @return your order or invoice id, when you gave one
     */
    public Optional<String> reference() {
        return Optional.ofNullable(reference);
    }

    /**
     * Returns the description shown to the customer, when there is one.
     *
     * @return the description shown to the customer, when there is one
     */
    public Optional<String> description() {
        return Optional.ofNullable(description);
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
     * The JSON object this request sends. Fields that are not set are left out, as the API expects.
     *
     * @return a fresh, mutable map of the fields
     */
    public Map<String, Object> toFields() {
        Map<String, Object> fields = new LinkedHashMap<>();
        fields.put("amount", amount);
        fields.put("currency", currency);
        fields.put("phone", phone);
        if (operator != null) {
            fields.put("operator", operator.id());
        }
        if (reference != null) {
            fields.put("reference", reference);
        }
        if (description != null) {
            fields.put("description", description);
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
    public TransactionRequest withIdempotencyKey(String key) {
        return toBuilder().idempotencyKey(key).build();
    }

    @Override
    public boolean equals(Object other) {
        if (this == other) {
            return true;
        }
        if (!(other instanceof TransactionRequest)) {
            return false;
        }
        TransactionRequest that = (TransactionRequest) other;
        return amount == that.amount
                && currency.equals(that.currency)
                && phone.equals(that.phone)
                && Objects.equals(operator, that.operator)
                && Objects.equals(reference, that.reference)
                && Objects.equals(description, that.description)
                && metadata.equals(that.metadata)
                && Objects.equals(idempotencyKey, that.idempotencyKey);
    }

    @Override
    public int hashCode() {
        return Objects.hash(
                amount, currency, phone, operator, reference, description, metadata, idempotencyKey);
    }

    @Override
    public String toString() {
        return "TransactionRequest{amount=" + amount + ", currency=" + currency + ", phone=" + phone
                + ", operator=" + operator + ", reference=" + reference + ", description=" + description
                + ", metadata=" + metadata + ", idempotencyKey=" + idempotencyKey + '}';
    }

    /** Builds a {@link TransactionRequest}. */
    public static final class Builder {

        private final long amount;
        private final String currency;
        private final String phone;
        private Operator operator;
        private String reference;
        private String description;
        private Map<String, String> metadata = Collections.emptyMap();
        private String idempotencyKey;

        private Builder(long amount, String currency, String phone) {
            this.amount = Preconditions.requirePositive(amount, "amount");
            this.currency = RequestValues.currency(currency);
            this.phone = Preconditions.requireNonBlank(phone, "phone");
        }

        private Builder(TransactionRequest source) {
            this.amount = source.amount;
            this.currency = source.currency;
            this.phone = source.phone;
            this.operator = source.operator;
            this.reference = source.reference;
            this.description = source.description;
            this.metadata = source.metadata;
            this.idempotencyKey = source.idempotencyKey;
        }

        /**
         * Sets the operator; {@code null} lets the server guess it from the number.
         *
         * @param operator the operator; {@code null} lets the server guess it from the number
         * @return this builder
         */
        public Builder operator(Operator operator) {
            this.operator = operator;
            return this;
        }

        /**
         * Sets your order or invoice id; {@code null} removes it.
         *
         * @param reference your order or invoice id; {@code null} removes it
         * @return this builder
         * @throws IllegalArgumentException when it is blank
         */
        public Builder reference(String reference) {
            this.reference = reference == null ? null : Preconditions.requireNonBlank(reference, "reference");
            return this;
        }

        /**
         * Sets the text shown to the customer; {@code null} removes it.
         *
         * @param description the text shown to the customer; {@code null} removes it
         * @return this builder
         * @throws IllegalArgumentException when it is blank
         */
        public Builder description(String description) {
            this.description = description == null ? null : Preconditions.requireNonBlank(description, "description");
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
        public TransactionRequest build() {
            return new TransactionRequest(this);
        }
    }
}
