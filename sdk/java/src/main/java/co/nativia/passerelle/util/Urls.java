package co.nativia.passerelle.util;

import java.nio.charset.StandardCharsets;

/** Percent-encodes the parts of a URL, the way {@code rawurlencode} does on the server side. */
public final class Urls {

    private static final String UNRESERVED =
            "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";

    private Urls() {
    }

    /**
     * Encodes one path segment, so an id holding {@code /} or {@code ?} cannot change the route.
     *
     * @param value the segment to encode, not {@code null}
     * @return the encoded segment
     */
    public static String encodePathSegment(String value) {
        return encode(Preconditions.requireNonNull(value, "value"));
    }

    /**
     * Encodes a query value. Same rules as a path segment: anything not unreserved is escaped.
     *
     * @param value the value to encode, not {@code null}
     * @return the encoded value
     */
    public static String encodeQueryValue(String value) {
        return encode(Preconditions.requireNonNull(value, "value"));
    }

    private static String encode(String value) {
        StringBuilder out = new StringBuilder(value.length());
        for (byte raw : value.getBytes(StandardCharsets.UTF_8)) {
            int octet = raw & 0xff;
            char ascii = (char) octet;
            if (octet < 0x80 && UNRESERVED.indexOf(ascii) >= 0) {
                out.append(ascii);
            } else {
                out.append('%');
                out.append(Character.toUpperCase(Character.forDigit((octet >>> 4) & 0x0f, 16)));
                out.append(Character.toUpperCase(Character.forDigit(octet & 0x0f, 16)));
            }
        }
        return out.toString();
    }
}
