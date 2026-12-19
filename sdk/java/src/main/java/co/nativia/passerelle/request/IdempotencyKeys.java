package co.nativia.passerelle.request;

import co.nativia.passerelle.util.Hex;

import java.security.SecureRandom;

/**
 * Makes and checks the {@code Idempotency-Key} header.
 *
 * <p>A key is 1 to 255 printable ASCII characters: no accents, no line break. Pass the same key
 * with the same arguments and nothing is paid twice.
 */
public final class IdempotencyKeys {

    /** The longest key the API accepts. */
    public static final int MAX_LENGTH = 255;

    private static final SecureRandom RANDOM = new SecureRandom();

    private IdempotencyKeys() {
    }

    /**
     * Returns whether the API would accept it.
     *
     * @param key the key to check, or {@code null}
     * @return whether the API would accept it
     */
    public static boolean isValid(String key) {
        if (key == null || key.isEmpty() || key.length() > MAX_LENGTH) {
            return false;
        }
        for (int i = 0; i < key.length(); i++) {
            char c = key.charAt(i);
            if (c < 0x20 || c > 0x7e) {
                return false;
            }
        }
        return true;
    }

    /**
     * Returns {@code key}.
     *
     * @param key the key to check
     * @return {@code key}
     * @throws IllegalArgumentException when the API would refuse it
     */
    public static String validate(String key) {
        if (!isValid(key)) {
            throw new IllegalArgumentException(
                    "An idempotency key is 1 to " + MAX_LENGTH + " characters, without accents or line breaks");
        }
        return key;
    }

    /**
     * Returns a fresh key, 32 hexadecimal characters, when you have none of your own.
     *
     * @return a fresh key, 32 hexadecimal characters, when you have none of your own
     */
    public static String random() {
        byte[] bytes = new byte[16];
        RANDOM.nextBytes(bytes);
        return Hex.encode(bytes);
    }
}
