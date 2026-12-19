package co.nativia.passerelle.util;

/**
 * A value the API sends as text, tied to a constant this client knows.
 *
 * <p>Enums implement it so an unknown value coming from a newer server can be kept as text instead
 * of being lost (see {@link co.nativia.passerelle.model.EnumValue}).
 */
public interface Identified {

    /**
     * The text the API uses for this value, e.g. {@code mtn_momo}. Never {@code null}.
     *
     * @return the API value
     */
    String id();
}
