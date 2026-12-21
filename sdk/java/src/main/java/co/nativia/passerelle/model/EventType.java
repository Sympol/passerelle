package co.nativia.passerelle.model;

import co.nativia.passerelle.util.Identified;

/**
 * What a webhook announces.
 *
 * <p>At most one {@code *.unconfirmed} can come before the final event: the deadline passed and the
 * operator has not said whether money moved. Passerelle never emits two final events for a
 * transaction; the final one can come late. The same event can be delivered more than once, or missed.
 */
public enum EventType implements Identified {

    /** A payment was created, and the operator has not confirmed it yet. */
    PAYMENT_UNCONFIRMED("payment.unconfirmed"),

    /** A payment succeeded. */
    PAYMENT_SUCCEEDED("payment.succeeded"),

    /** A payment failed. */
    PAYMENT_FAILED("payment.failed"),

    /** A payment expired. */
    PAYMENT_EXPIRED("payment.expired"),

    /** A payout was created, and the operator has not confirmed it yet. */
    PAYOUT_UNCONFIRMED("payout.unconfirmed"),

    /** A payout succeeded. */
    PAYOUT_SUCCEEDED("payout.succeeded"),

    /** A payout failed. */
    PAYOUT_FAILED("payout.failed"),

    /** A payout expired. */
    PAYOUT_EXPIRED("payout.expired"),

    /** A refund was created, and the operator has not confirmed it yet. */
    REFUND_UNCONFIRMED("refund.unconfirmed"),

    /** A refund succeeded. */
    REFUND_SUCCEEDED("refund.succeeded"),

    /** A refund failed. */
    REFUND_FAILED("refund.failed"),

    /** A refund expired. */
    REFUND_EXPIRED("refund.expired");

    private final String id;

    EventType(String id) {
        this.id = id;
    }

    @Override
    public String id() {
        return id;
    }

    /**
     * Returns whether this is the final event for its transaction, rather than an {@code *.unconfirmed}
     * one.
     *
     * @return whether this is the final event for its transaction, rather than an
     *         {@code *.unconfirmed} one
     */
    public boolean isFinal() {
        return !id.endsWith(".unconfirmed");
    }
}
