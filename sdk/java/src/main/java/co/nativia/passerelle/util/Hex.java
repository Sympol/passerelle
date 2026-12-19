package co.nativia.passerelle.util;

/** Turns bytes into the lowercase hexadecimal text used by idempotency keys and signatures. */
public final class Hex {

    private static final char[] DIGITS = "0123456789abcdef".toCharArray();

    private Hex() {
    }

    /**
     * Returns twice as many characters as there are bytes.
     *
     * @param bytes the bytes to write, not {@code null}
     * @return twice as many characters as there are bytes
     */
    public static String encode(byte[] bytes) {
        Preconditions.requireNonNull(bytes, "bytes");
        char[] out = new char[bytes.length * 2];
        for (int i = 0; i < bytes.length; i++) {
            int value = bytes[i] & 0xff;
            out[i * 2] = DIGITS[value >>> 4];
            out[i * 2 + 1] = DIGITS[value & 0x0f];
        }
        return new String(out);
    }
}
