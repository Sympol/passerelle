package co.nativia.passerelle.model;

import co.nativia.passerelle.util.Identified;

/**
 * A mobile money operator.
 *
 * <p>A newer server can answer with one this client does not list yet: it arrives as
 * {@link EnumValue#ofText(String)} rather than being lost.
 */
public enum Operator implements Identified {

    /** MTN Mobile Money. */
    MTN_MOMO("mtn_momo"),

    /** Orange Money. */
    ORANGE_MONEY("orange_money"),

    /** Wave. */
    WAVE("wave"),

    /** M-Pesa. */
    MPESA("mpesa"),

    /** Airtel Money. */
    AIRTEL_MONEY("airtel_money"),

    /** Moov Money. */
    MOOV_MONEY("moov_money");

    private final String id;

    Operator(String id) {
        this.id = id;
    }

    @Override
    public String id() {
        return id;
    }
}
