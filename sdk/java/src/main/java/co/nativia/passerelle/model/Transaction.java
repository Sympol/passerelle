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
 * A payment, a payout or a refund.
 *
 * <p>Immutable. Amounts are integers in the currency's minor unit: {@code 500} is 500 XOF,
 * {@code 50000} is 500.00 KES.
 */
public final class Transaction {

    private final String id;
    private final EnumValue<TransactionKind> kind;
    private final String accountId;
    private final long amount;
    private final String currency;
    private final EnumValue<Operator> operator;
    private final String phone;
    private final EnumValue<Status> status;
    private final EnumValue<FailureCode> failureCode;
    private final String failureMessage;
    private final String reference;
    private final String description;
    private final Map<String, String> metadata;
    private final String operatorReference;
    private final String paymentId;
    private final long amountRefunded;
    private final NextAction nextAction;
    private final boolean livemode;
    private final Instant createdAt;
    private final Instant updatedAt;
    private final Instant expiresAt;
    private final Map<String, Object> raw;

    private Transaction(
            String id,
            EnumValue<TransactionKind> kind,
            String accountId,
            long amount,
            String currency,
            EnumValue<Operator> operator,
            String phone,
            EnumValue<Status> status,
            EnumValue<FailureCode> failureCode,
            String failureMessage,
            String reference,
            String description,
            Map<String, String> metadata,
            String operatorReference,
            String paymentId,
            long amountRefunded,
            NextAction nextAction,
            boolean livemode,
            Instant createdAt,
            Instant updatedAt,
            Instant expiresAt,
            Map<String, Object> raw) {
        this.id = id;
        this.kind = kind;
        this.accountId = accountId;
        this.amount = amount;
        this.currency = currency;
        this.operator = operator;
        this.phone = phone;
        this.status = status;
        this.failureCode = failureCode;
        this.failureMessage = failureMessage;
        this.reference = reference;
        this.description = description;
        this.metadata = metadata;
        this.operatorReference = operatorReference;
        this.paymentId = paymentId;
        this.amountRefunded = amountRefunded;
        this.nextAction = nextAction;
        this.livemode = livemode;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
        this.expiresAt = expiresAt;
        this.raw = Collections.unmodifiableMap(new LinkedHashMap<>(raw));
    }

    /**
     * Returns the transaction.
     *
     * @param data the JSON object the API sent
     * @return the transaction
     * @throws JsonException when a field the API always sends is missing
     */
    public static Transaction fromMap(Map<String, Object> data) {
        Preconditions.requireNonNull(data, "data");
        Map<String, Object> nextAction = Json.object(data, "next_action");
        return new Transaction(
                Json.requireString(data, "id"),
                EnumValue.parse(TransactionKind.class, Json.requireString(data, "object")),
                Json.requireString(data, "account_id"),
                Json.number(data, "amount"),
                Json.requireString(data, "currency"),
                EnumValue.parse(Operator.class, Json.requireString(data, "operator")),
                Json.requireString(data, "phone"),
                EnumValue.parse(Status.class, Json.requireString(data, "status")),
                EnumValue.parseOrNull(FailureCode.class, Json.str(data, "failure_code")),
                Json.str(data, "failure_message"),
                Json.str(data, "reference"),
                Json.str(data, "description"),
                Json.stringMap(data, "metadata"),
                Json.str(data, "operator_reference"),
                Json.str(data, "payment_id"),
                Json.number(data, "amount_refunded"),
                nextAction == null ? null : NextAction.fromMap(nextAction),
                Json.bool(data, "livemode"),
                Dates.parse(Json.requireString(data, "created_at")),
                Dates.parse(Json.requireString(data, "updated_at")),
                Dates.parse(Json.requireString(data, "expires_at")),
                data);
    }

    /**
     * Returns the transaction id.
     *
     * @return the transaction id
     */
    public String id() {
        return id;
    }

    /**
     * Returns which way money goes: the API's {@code object}.
     *
     * @return which way money goes: the API's {@code object}
     */
    public EnumValue<TransactionKind> kind() {
        return kind;
    }

    /**
     * Returns the merchant account that owns it. {@code acct_default} for a single merchant.
     *
     * @return the merchant account that owns it. {@code acct_default} for a single merchant.
     */
    public String accountId() {
        return accountId;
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
     * Returns the ISO 4217 currency code, e.g. {@code XAF}.
     *
     * @return the ISO 4217 currency code, e.g. {@code XAF}
     */
    public String currency() {
        return currency;
    }

    /**
     * Returns the operator, guessed from the number when it was not given.
     *
     * @return the operator, guessed from the number when it was not given
     */
    public EnumValue<Operator> operator() {
        return operator;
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
     * Returns where the transaction is. {@link Status#isOpen()} says whether it can still change.
     *
     * @return where the transaction is. {@link Status#isOpen()} says whether it can still change.
     */
    public EnumValue<Status> status() {
        return status;
    }

    /**
     * Returns why it failed, empty while it has not.
     *
     * @return why it failed, empty while it has not
     */
    public Optional<EnumValue<FailureCode>> failureCode() {
        return Optional.ofNullable(failureCode);
    }

    /**
     * Returns the message the operator gave, when it gave one.
     *
     * @return the message the operator gave, when it gave one
     */
    public Optional<String> failureMessage() {
        return Optional.ofNullable(failureMessage);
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
     * Returns the text values you sent, returned as is.
     *
     * @return the text values you sent, returned as is
     */
    public Map<String, String> metadata() {
        return metadata;
    }

    /**
     * Returns the operator's own id for this transaction, when the operator gave one.
     *
     * @return the operator's own id for this transaction, when the operator gave one
     */
    public Optional<String> operatorReference() {
        return Optional.ofNullable(operatorReference);
    }

    /**
     * Returns on a refund, the payment it gives money back for.
     *
     * @return on a refund, the payment it gives money back for
     */
    public Optional<String> paymentId() {
        return Optional.ofNullable(paymentId);
    }

    /**
     * Returns on a payment, the part refunded or being refunded, {@code 0} elsewhere.
     *
     * @return on a payment, the part refunded or being refunded, {@code 0} elsewhere
     */
    public long amountRefunded() {
        return amountRefunded;
    }

    /**
     * Returns what the customer must do next, when the operator needs a page or an app.
     *
     * @return what the customer must do next, when the operator needs a page or an app
     */
    public Optional<NextAction> nextAction() {
        return Optional.ofNullable(nextAction);
    }

    /**
     * Returns whether this is a real transaction, {@code false} on the simulator.
     *
     * @return whether this is a real transaction, {@code false} on the simulator
     */
    public boolean livemode() {
        return livemode;
    }

    /**
     * Returns when the transaction was created.
     *
     * @return when the transaction was created
     */
    public Instant createdAt() {
        return createdAt;
    }

    /**
     * Returns when it last changed.
     *
     * @return when it last changed
     */
    public Instant updatedAt() {
        return updatedAt;
    }

    /**
     * Returns the instant Passerelle asks the operator one last time, after which an open transaction
     * becomes final or unconfirmed.
     *
     * @return the instant Passerelle asks the operator one last time, after which an open
     *         transaction becomes final or unconfirmed
     */
    public Instant expiresAt() {
        return expiresAt;
    }

    /**
     * Returns the JSON Passerelle sent, to pass on to your app. Holds any field newer than this version of
     * the client.
     *
     * @return the JSON Passerelle sent, to pass on to your app. Holds any field newer than this
     *         version of the client.
     */
    public Map<String, Object> raw() {
        return raw;
    }

    @Override
    public boolean equals(Object other) {
        return other instanceof Transaction && raw.equals(((Transaction) other).raw);
    }

    @Override
    public int hashCode() {
        return raw.hashCode();
    }

    @Override
    public String toString() {
        return "Transaction" + raw;
    }
}
