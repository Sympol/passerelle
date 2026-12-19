package co.nativia.passerelle.util;

/**
 * Argument checks shared by the client.
 *
 * <p>They fail fast with an {@link IllegalArgumentException}, the standard Java way to tell a
 * caller it passed something the library cannot use.
 */
public final class Preconditions {

    private Preconditions() {
    }

    /**
     * Returns {@code value}.
     *
     * @param value the value to check, not {@code null}
     * @param name  the argument name used in the message
     * @param <T>   the value type
     * @return {@code value}
     * @throws IllegalArgumentException when {@code value} is {@code null}
     */
    public static <T> T requireNonNull(T value, String name) {
        if (value == null) {
            throw new IllegalArgumentException(name + " must not be null");
        }
        return value;
    }

    /**
     * Returns {@code value}.
     *
     * @param value the text to check
     * @param name  the argument name used in the message
     * @return {@code value}
     * @throws IllegalArgumentException when {@code value} is {@code null} or blank
     */
    public static String requireNonBlank(String value, String name) {
        if (value == null || value.trim().isEmpty()) {
            throw new IllegalArgumentException(name + " must not be blank");
        }
        return value;
    }

    /**
     * Returns {@code value}.
     *
     * @param value the number to check
     * @param name  the argument name used in the message
     * @return {@code value}
     * @throws IllegalArgumentException when {@code value} is not strictly positive
     */
    public static long requirePositive(long value, String name) {
        if (value <= 0) {
            throw new IllegalArgumentException(name + " must be greater than 0, got " + value);
        }
        return value;
    }

    /**
     * Returns {@code value}.
     *
     * @param value   the number to check
     * @param minimum the lowest value accepted
     * @param name    the argument name used in the message
     * @return {@code value}
     * @throws IllegalArgumentException when {@code value} is below {@code minimum}
     */
    public static int requireAtLeast(int value, int minimum, String name) {
        if (value < minimum) {
            throw new IllegalArgumentException(name + " must be at least " + minimum + ", got " + value);
        }
        return value;
    }

    /**
     * Returns {@code value}.
     *
     * @param value the duration to check
     * @param name  the argument name used in the message
     * @return {@code value}
     * @throws IllegalArgumentException when {@code value} is {@code null} or not strictly positive
     */
    public static java.time.Duration requirePositive(java.time.Duration value, String name) {
        requireNonNull(value, name);
        if (value.isZero() || value.isNegative()) {
            throw new IllegalArgumentException(name + " must be greater than 0, got " + value);
        }
        return value;
    }
}
