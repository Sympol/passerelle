package co.nativia.passerelle.model;

import co.nativia.passerelle.util.Identified;

/** What caused one line of a transaction's history. */
public enum TransitionSource implements Identified {

    /** An API call: the merchant created the transaction, or asked for a refresh. */
    API("api"),

    /** The operator, through a webhook or a poll. */
    OPERATOR("operator"),

    /** A timer: the deadline passed, or the operator was asked again at its delay. */
    TIMER("timer"),

    /** Recovery after an answer was lost. */
    RECOVERY("recovery"),

    /** Reconciliation with the operator's statement. */
    RECONCILIATION("reconciliation"),

    /** Changed by hand in the Passerelle dashboard. */
    MANUAL("manual");

    private final String id;

    TransitionSource(String id) {
        this.id = id;
    }

    @Override
    public String id() {
        return id;
    }
}
