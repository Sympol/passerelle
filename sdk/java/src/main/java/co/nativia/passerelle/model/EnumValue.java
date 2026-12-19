package co.nativia.passerelle.model;

import co.nativia.passerelle.util.Identified;
import co.nativia.passerelle.util.Preconditions;

import java.util.Objects;
import java.util.Optional;

/**
 * A value the API sends as text, tied to a constant of an enum when this client knows that value.
 *
 * <p>A newer server can send a value this version of the client does not know, such as a new
 * operator. It is kept as text rather than dropped, so a webhook keeps working after the server is
 * upgraded: {@link #known()} is then empty while {@link #id()} still holds what the server sent.
 *
 * @param <E> the enum the value belongs to
 */
public final class EnumValue<E extends Enum<E> & Identified> implements Identified {

    private final E known;
    private final String id;

    private EnumValue(E known, String id) {
        this.known = known;
        this.id = id;
    }

    /**
     * Returns the value.
     *
     * @param value a constant this client knows, not {@code null}
     * @param <E>   the enum type
     * @return the value
     */
    public static <E extends Enum<E> & Identified> EnumValue<E> of(E value) {
        Preconditions.requireNonNull(value, "value");
        return new EnumValue<>(value, value.id());
    }

    /**
     * Returns a value this client cannot tie to a constant.
     *
     * @param id  the text the server sent, not blank
     * @param <E> the enum type
     * @return a value this client cannot tie to a constant
     */
    public static <E extends Enum<E> & Identified> EnumValue<E> ofText(String id) {
        return new EnumValue<>(null, Preconditions.requireNonBlank(id, "id"));
    }

    /**
     * Returns the matching constant, or the text when this client does not know it.
     *
     * @param type the enum type, not {@code null}
     * @param id   the text the server sent, not blank
     * @param <E>  the enum type
     * @return the matching constant, or the text when this client does not know it
     */
    public static <E extends Enum<E> & Identified> EnumValue<E> parse(Class<E> type, String id) {
        Preconditions.requireNonNull(type, "type");
        String value = Preconditions.requireNonBlank(id, "id");
        for (E candidate : type.getEnumConstants()) {
            if (candidate.id().equals(value)) {
                return of(candidate);
            }
        }
        return ofText(value);
    }

    /**
     * Returns the value, or {@code null} when {@code id} is {@code null}.
     *
     * @param type the enum type, not {@code null}
     * @param id   the text the server sent, or {@code null}
     * @param <E>  the enum type
     * @return the value, or {@code null} when {@code id} is {@code null}
     */
    public static <E extends Enum<E> & Identified> EnumValue<E> parseOrNull(Class<E> type, String id) {
        return id == null ? null : parse(type, id);
    }

    /**
     * Returns the constant, or empty when the server sent a value this client does not know.
     *
     * @return the constant, or empty when the server sent a value this client does not know
     */
    public Optional<E> known() {
        return Optional.ofNullable(known);
    }

    /**
     * Returns whether this value is that constant.
     *
     * @param value a constant
     * @return whether this value is that constant
     */
    public boolean is(E value) {
        return known != null && known == value;
    }

    @Override
    public String id() {
        return id;
    }

    @Override
    public boolean equals(Object other) {
        if (this == other) {
            return true;
        }
        if (!(other instanceof EnumValue)) {
            return false;
        }
        EnumValue<?> that = (EnumValue<?>) other;
        return Objects.equals(known, that.known) && id.equals(that.id);
    }

    @Override
    public int hashCode() {
        return Objects.hash(known, id);
    }

    @Override
    public String toString() {
        return id;
    }
}
