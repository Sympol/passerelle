package co.nativia.passerelle.model;

import co.nativia.passerelle.util.Identified;

/** Which way money goes: what the API calls the {@code object} of a transaction. */
public enum TransactionKind implements Identified {

    /** Money comes in: a customer pays the merchant. */
    PAYMENT("payment"),

    /** Money goes out: the merchant sends money to a phone number. */
    PAYOUT("payout"),

    /** Money goes back: a payment, in full or in part, is given back to the payer. */
    REFUND("refund");

    private final String id;

    TransactionKind(String id) {
        this.id = id;
    }

    @Override
    public String id() {
        return id;
    }
}
