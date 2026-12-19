package co.nativia.passerelle.model;

import co.nativia.passerelle.util.Identified;

/**
 * Where a transaction is.
 *
 * <p>{@link #PENDING} and {@link #UNCONFIRMED} are open, the others final. {@code unconfirmed} means
 * the operator has not said whether money moved: Passerelle keeps asking, then reconciliation
 * decides. Wait for the final webhook before delivering anything.
 */
public enum Status implements Identified {

    /** Open: the customer has not confirmed yet. */
    PENDING("pending"),

    /** Open: the operator has not confirmed whether money moved. */
    UNCONFIRMED("unconfirmed"),

    /** Final: money moved. */
    SUCCEEDED("succeeded"),

    /** Final: the operator refused, or could not be reached in time. */
    FAILED("failed"),

    /** Final: nobody confirmed before the deadline. */
    EXPIRED("expired");

    private final String id;

    Status(String id) {
        this.id = id;
    }

    @Override
    public String id() {
        return id;
    }

    /**
     * Returns whether the transaction can still change status: {@code pending} or {@code unconfirmed}.
     *
     * @return whether the transaction can still change status: {@code pending} or {@code unconfirmed}
     */
    public boolean isOpen() {
        return this == PENDING || this == UNCONFIRMED;
    }
}
