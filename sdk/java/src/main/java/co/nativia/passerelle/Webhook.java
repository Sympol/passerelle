package co.nativia.passerelle;

import co.nativia.passerelle.error.SignatureException;
import co.nativia.passerelle.model.Event;
import co.nativia.passerelle.util.Hex;
import co.nativia.passerelle.util.Json;
import co.nativia.passerelle.util.Preconditions;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Checks and reads the webhooks Passerelle sends you.
 *
 * <p>A webhook carries the header {@code Passerelle-Signature: t=<unix seconds>,v1=<hex>}, where
 * {@code v1} is the HMAC-SHA256 of {@code "<t>.<raw body>"} with your webhook secret. {@link #parse}
 * checks that signature, refuses an old request so it cannot be replayed, and then turns the body
 * into an {@link Event}. It needs no secret key: the webhook secret is another value, found in your
 * Passerelle configuration.
 *
 * <p>Verify the bytes you received, before any JSON library reads and rewrites them: a body decoded
 * and encoded again is not the body the server signed.
 *
 * <pre>{@code
 * Event event = Webhook.parse(rawBody, signatureHeader, webhookSecret);
 * if (event.type().is(EventType.PAYMENT_SUCCEEDED)) {
 *     markAsPaid(event.data().reference());
 * }
 * }</pre>
 */
public final class Webhook {

    /** The header Passerelle signs its webhooks in. */
    public static final String SIGNATURE_HEADER = "Passerelle-Signature";

    /** How old a webhook may be by default: five minutes, in either direction of clock drift. */
    public static final Duration DEFAULT_TOLERANCE = Duration.ofMinutes(5);

    private static final Pattern TIMESTAMP = Pattern.compile("[0-9]{1,12}");
    private static final Pattern SIGNATURE = Pattern.compile("[0-9a-f]{64}");

    private Webhook() {
    }

    /**
     * Checks the signature of a webhook and reads it, allowing five minutes of clock drift.
     *
     * @param payload   the raw body, exactly as it was received
     * @param signature the value of the {@code Passerelle-Signature} header
     * @param secrets   the webhook secret, or several while you replace one with another
     * @return the event it announces
     * @throws SignatureException       when the signature is missing, does not match, or the
     *                                  webhook is older than five minutes
     * @throws IllegalArgumentException when no secret is given
     */
    public static Event parse(String payload, String signature, String... secrets) throws SignatureException {
        Preconditions.requireNonNull(payload, "payload");
        return parseBody(payload.getBytes(StandardCharsets.UTF_8), signature, DEFAULT_TOLERANCE, secrets);
    }

    /**
     * Checks the signature of a webhook and reads it, allowing five minutes of clock drift.
     *
     * @param payload   the raw body, exactly as it was received
     * @param signature the value of the {@code Passerelle-Signature} header
     * @param secrets   the webhook secret, or several while you replace one with another
     * @return the event it announces
     * @throws SignatureException       when the signature is missing, does not match, or the
     *                                  webhook is older than five minutes
     * @throws IllegalArgumentException when no secret is given
     */
    public static Event parse(byte[] payload, String signature, String... secrets) throws SignatureException {
        return parseBody(payload, signature, DEFAULT_TOLERANCE, secrets);
    }

    /**
     * Checks the signature of a webhook and reads it.
     *
     * @param payload   the raw body, exactly as it was received
     * @param signature the value of the {@code Passerelle-Signature} header
     * @param tolerance how far from now the timestamp may be; a positive duration, five minutes
     *                  in {@link #DEFAULT_TOLERANCE}
     * @param secrets   the webhook secret, or several while you replace one with another
     * @return the event it announces
     * @throws SignatureException       when the signature is missing, does not match, or the
     *                                  webhook is outside the tolerance
     * @throws IllegalArgumentException when no secret is given or the tolerance is negative
     */
    public static Event parse(byte[] payload, String signature, Duration tolerance, String... secrets)
            throws SignatureException {
        return parseBody(payload, signature, tolerance, secrets);
    }

    /**
     * Checks the signature of a webhook and reads it.
     *
     * @param payload   the raw body, exactly as it was received
     * @param signature the value of the {@code Passerelle-Signature} header
     * @param tolerance how far from now the timestamp may be; five minutes in
     *                  {@link #DEFAULT_TOLERANCE}
     * @param secrets   the webhook secret, or several while you replace one with another
     * @return the event it announces
     * @throws SignatureException       when the signature is missing, does not match, or the
     *                                  webhook is outside the tolerance
     * @throws IllegalArgumentException when no secret is given or the tolerance is negative
     */
    public static Event parse(String payload, String signature, Duration tolerance, String... secrets)
            throws SignatureException {
        Preconditions.requireNonNull(payload, "payload");
        return parseBody(payload.getBytes(StandardCharsets.UTF_8), signature, tolerance, secrets);
    }

    private static Event parseBody(byte[] payload, String signature, Duration tolerance, String[] secrets)
            throws SignatureException {
        Preconditions.requireNonNull(payload, "payload");
        Preconditions.requireNonNull(tolerance, "tolerance");
        if (tolerance.isNegative()) {
            throw new IllegalArgumentException("tolerance must not be negative, got " + tolerance);
        }
        requireSecrets(secrets);
        SignedHeader header = SignedHeader.read(signature);
        long now = Instant.now().getEpochSecond();
        long age = Math.abs(now - header.timestamp);
        if (Duration.ofSeconds(age).compareTo(tolerance) > 0) {
            throw new SignatureException("This webhook is too old, or the clock of this server is wrong");
        }
        for (String secret : secrets) {
            byte[] expected = digest(payload, secret, header.timestamp);
            for (String candidate : header.signatures) {
                if (MessageDigest.isEqual(
                        Hex.encode(expected).getBytes(StandardCharsets.US_ASCII),
                        candidate.getBytes(StandardCharsets.US_ASCII))) {
                    return Event.fromMap(Json.parseObject(new String(payload, StandardCharsets.UTF_8)));
                }
            }
        }
        throw new SignatureException("Wrong signature: check the webhook secret, and that the body is the raw one");
    }

    /**
     * Writes the header Passerelle would send with this body. For your own tests, and for a
     * simulator that needs to sign what it sends.
     *
     * @param payload the raw body to sign
     * @param secret  the webhook secret
     * @return a valid {@code Passerelle-Signature} value, timestamped now
     */
    public static String sign(String payload, String secret) {
        Preconditions.requireNonNull(payload, "payload");
        return sign(payload.getBytes(StandardCharsets.UTF_8), secret, Instant.now());
    }

    /**
     * Writes the header Passerelle would send with this body, at a given instant.
     *
     * @param payload   the raw body to sign
     * @param secret    the webhook secret
     * @param timestamp the instant written in the {@code t} parameter
     * @return a valid {@code Passerelle-Signature} value
     */
    public static String sign(String payload, String secret, Instant timestamp) {
        Preconditions.requireNonNull(payload, "payload");
        return sign(payload.getBytes(StandardCharsets.UTF_8), secret, timestamp);
    }

    /**
     * Writes the header Passerelle would send with this body, at a given instant.
     *
     * @param payload   the raw body to sign
     * @param secret    the webhook secret
     * @param timestamp the instant written in the {@code t} parameter
     * @return a valid {@code Passerelle-Signature} value
     */
    public static String sign(byte[] payload, String secret, Instant timestamp) {
        Preconditions.requireNonNull(payload, "payload");
        requireSecrets(new String[] {secret});
        long seconds = Preconditions.requireNonNull(timestamp, "timestamp").getEpochSecond();
        return "t=" + seconds + ",v1=" + Hex.encode(digest(payload, secret, seconds));
    }

    private static void requireSecrets(String[] secrets) {
        if (secrets == null || secrets.length == 0) {
            throw new IllegalArgumentException("At least one webhook secret is required");
        }
        for (String secret : secrets) {
            if (secret == null || secret.trim().isEmpty()) {
                throw new IllegalArgumentException("The webhook secret must not be blank: anyone could sign a webhook");
            }
        }
    }

    private static byte[] digest(byte[] payload, String secret, long timestamp) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            mac.update(Long.toString(timestamp).getBytes(StandardCharsets.US_ASCII));
            mac.update((byte) '.');
            return mac.doFinal(payload);
        } catch (GeneralSecurityException impossible) {
            throw new IllegalStateException("HmacSHA256 is part of every Java runtime", impossible);
        }
    }

    /** The parsed value of a {@code Passerelle-Signature} header. */
    private static final class SignedHeader {

        private final long timestamp;
        private final List<String> signatures;

        private SignedHeader(long timestamp, List<String> signatures) {
            this.timestamp = timestamp;
            this.signatures = signatures;
        }

        private static SignedHeader read(String header) throws SignatureException {
            if (header == null || header.trim().isEmpty()) {
                throw new SignatureException("Missing Passerelle-Signature header");
            }
            Long timestamp = null;
            List<String> signatures = new ArrayList<>();
            for (String part : header.split(",")) {
                String token = part.trim();
                int equals = token.indexOf('=');
                if (equals <= 0) {
                    continue;
                }
                String name = token.substring(0, equals).trim();
                String value = token.substring(equals + 1).trim();
                if (name.equals("t")) {
                    if (!TIMESTAMP.matcher(value).matches()) {
                        throw new SignatureException("Malformed timestamp in the Passerelle-Signature header");
                    }
                    timestamp = Long.parseLong(value);
                } else if (name.equals("v1") && SIGNATURE.matcher(value).matches()) {
                    signatures.add(value);
                }
            }
            if (timestamp == null || signatures.isEmpty()) {
                throw new SignatureException("Missing or malformed Passerelle-Signature header");
            }
            return new SignedHeader(timestamp, signatures);
        }
    }
}
