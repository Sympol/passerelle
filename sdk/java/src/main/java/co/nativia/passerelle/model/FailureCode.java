package co.nativia.passerelle.model;

import co.nativia.passerelle.util.Identified;

/** Why a transaction failed, when it did. */
public enum FailureCode implements Identified {

    /** The customer's wallet does not hold enough. */
    INSUFFICIENT_FUNDS("insufficient_funds"),

    /** The customer refused the prompt on their phone. */
    REJECTED_BY_USER("rejected_by_user"),

    /** The number is not a wallet, or is not reachable by this operator. */
    INVALID_ACCOUNT("invalid_account"),

    /** A cap was hit: per transaction, per day, or on the wallet. */
    LIMIT_EXCEEDED("limit_exceeded"),

    /** The operator could not be reached, and confirmed the call never arrived. */
    OPERATOR_UNAVAILABLE("operator_unavailable"),

    /** The operator was reached, and answered with an error. */
    OPERATOR_ERROR("operator_error"),

    /** Nothing was confirmed before the deadline. */
    TIMEOUT("timeout");

    private final String id;

    FailureCode(String id) {
        this.id = id;
    }

    @Override
    public String id() {
        return id;
    }
}
