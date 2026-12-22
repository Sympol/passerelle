package co.nativia.passerelle;

import co.nativia.passerelle.error.SignatureException;
import co.nativia.passerelle.model.Event;
import co.nativia.passerelle.model.EventType;
import co.nativia.passerelle.util.Json;
import co.nativia.passerelle.util.JsonException;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class WebhookTest {

    private static final String SECRET = "whsec_test";
    private static final String NEXT_SECRET = "whsec_next";

    @Test
    void signsAndReadsBackAWebhook() throws Exception {
        String payload = Fixtures.eventJson();

        String header = Webhook.sign(payload, SECRET);

        String[] parts = header.split(",");
        assertEquals(2, parts.length);
        assertTrue(parts[0].matches("t=[0-9]{1,12}"), header);
        assertTrue(parts[1].matches("v1=[0-9a-f]{64}"), header);

        Event event = Webhook.parse(payload, header, SECRET);

        assertEquals("evt_1", event.id());
        assertEquals(EventType.PAYMENT_SUCCEEDED, event.type().known().get());
        assertEquals("pay_1", event.data().id());
        assertEquals(Json.parseObject(payload), event.raw());
    }

    @Test
    void everyOverloadReadsTheSameEvent() throws Exception {
        String payload = Fixtures.eventJson();
        byte[] bytes = payload.getBytes(StandardCharsets.UTF_8);
        String header = Webhook.sign(payload, SECRET);

        assertEquals("evt_1", Webhook.parse(payload, header, SECRET).id());
        assertEquals("evt_1", Webhook.parse(bytes, header, SECRET).id());
        assertEquals("evt_1", Webhook.parse(payload, header, Duration.ofMinutes(5), SECRET).id());
        assertEquals("evt_1", Webhook.parse(bytes, header, Duration.ofMinutes(5), SECRET).id());
    }

    @Test
    void theSignatureIsTheHmacOfTheTimestampDotTheRawBody() throws Exception {
        String payload = "{\"id\":\"evt_1\"}";

        String header = Webhook.sign(payload, "whsec_test", Instant.ofEpochSecond(1734250000L));

        assertEquals("t=1734250000,v1=6533838db64c21cd038c5bd0125bab2bcf326651c0c260327d0431f084e4f63a", header);
        Instant now = Instant.now();
        assertEquals(Webhook.sign(payload, "whsec_test", now), Webhook.sign(payload, "whsec_test", now));
    }

    @Test
    void signsBytesAtAGivenInstant() {
        byte[] payload = "{\"id\":\"evt_1\"}".getBytes(StandardCharsets.UTF_8);
        Instant at = Instant.ofEpochSecond(1734250000L);

        assertEquals("t=1734250000,v1=6533838db64c21cd038c5bd0125bab2bcf326651c0c260327d0431f084e4f63a",
                Webhook.sign(payload, "whsec_test", at));
    }

    @Test
    void refusesABodyThatDoesNotHaveTheSignedBytes() throws Exception {
        String payload = Fixtures.eventJson();
        Instant signedAt = Instant.now();
        String header = Webhook.sign(payload, SECRET, signedAt);

        assertThrows(SignatureException.class, () -> Webhook.parse(payload + " ", header, SECRET));
        assertThrows(SignatureException.class, () -> Webhook.parse(payload.replace("evt_1", "evt_2"), header, SECRET));
        assertThrows(SignatureException.class, () -> Webhook.parse(payload, header, "another_secret"));

        String tamperedTimestamp = "t=" + (signedAt.getEpochSecond() - 1) + header.substring(header.indexOf(','));
        assertThrows(SignatureException.class, () -> Webhook.parse(payload, tamperedTimestamp, SECRET));
    }

    @Test
    void refusesASignatureThatIsMissingOrMalformed() {
        String payload = Fixtures.eventJson();
        String valid = Webhook.sign(payload, SECRET);
        String validDigest = valid.substring(valid.indexOf("v1=") + 3);

        String[] malformed = {
                null, "", "   ", "abc", "t=abc,v1=" + validDigest, "t=-1,v1=" + validDigest,
                "t=123,v1=short", "t=123,v1=" + validDigest.toUpperCase(), "v1=" + validDigest,
                "t=123", "t=123,v1=", "=,", "t=123,v1=zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz",
                "t=12345678901234567890,v1=" + validDigest
        };
        for (String header : malformed) {
            assertThrows(SignatureException.class, () -> Webhook.parse(payload, header, SECRET),
                    "should refuse: " + header);
        }
        SignatureException missing = assertThrows(SignatureException.class, () -> Webhook.parse(payload, null, SECRET));
        assertEquals("Missing Passerelle-Signature header", missing.getMessage());
    }

    @Test
    void refusesAWebhookThatIsTooOldOrTooFarInTheFuture() throws Exception {
        String payload = Fixtures.eventJson();
        String old = Webhook.sign(payload, SECRET, Instant.now().minusSeconds(3600));
        String future = Webhook.sign(payload, SECRET, Instant.now().plusSeconds(3600));

        SignatureException tooOld = assertThrows(SignatureException.class, () -> Webhook.parse(payload, old, SECRET));
        assertTrue(tooOld.getMessage().contains("too old"));
        assertThrows(SignatureException.class, () -> Webhook.parse(payload, future, SECRET));

        String recent = Webhook.sign(payload, SECRET, Instant.now().minusSeconds(20));
        assertThrows(SignatureException.class, () -> Webhook.parse(payload, recent, Duration.ofSeconds(10), SECRET));
        assertEquals("evt_1", Webhook.parse(payload, recent, Duration.ofSeconds(60), SECRET).id());
        assertEquals("evt_1", Webhook.parse(payload, recent, SECRET).id());
    }

    @Test
    void acceptsOneOfSeveralSecretsSoAWebhookSecretCanBeRotated() throws Exception {
        String payload = Fixtures.eventJson();
        String signedWithNext = Webhook.sign(payload, NEXT_SECRET);

        assertEquals("evt_1", Webhook.parse(payload, signedWithNext, SECRET, NEXT_SECRET).id());
        assertThrows(SignatureException.class, () -> Webhook.parse(payload, signedWithNext, SECRET));
    }

    @Test
    void acceptsAHeaderWithSeveralSignaturesSpacesOrExtraParameters() throws Exception {
        String payload = Fixtures.eventJson();
        String valid = Webhook.sign(payload, SECRET);
        String timestamp = valid.substring(0, valid.indexOf(','));
        String digest = valid.substring(valid.indexOf("v1=") + 3);

        String anotherSignature = "v1=" + "0000000000000000000000000000000000000000000000000000000000000000";
        assertEquals("evt_1", Webhook.parse(payload, timestamp + "," + anotherSignature + ",v1=" + digest, SECRET).id());
        assertEquals("evt_1", Webhook.parse(payload, valid.replace(",", ", "), SECRET).id());
        assertEquals("evt_1", Webhook.parse(payload, " " + valid + ",v0=abc", SECRET).id());
        assertEquals("evt_1", Webhook.parse(payload, "extra=1," + valid, SECRET).id());
        assertEquals("evt_1", Webhook.parse(payload, valid + ",t=" + timestamp.substring(2), SECRET).id());
    }

    @Test
    void refusesToCheckAgainstAnEmptyOrAbsentSecret() {
        String payload = Fixtures.eventJson();
        String header = Webhook.sign(payload, SECRET);

        assertThrows(IllegalArgumentException.class, () -> Webhook.parse(payload, header));
        assertThrows(IllegalArgumentException.class, () -> Webhook.parse(payload, header, (String[]) null));
        assertThrows(IllegalArgumentException.class, () -> Webhook.parse(payload, header, (String) null));
        assertThrows(IllegalArgumentException.class, () -> Webhook.parse(payload, header, " "));
        assertThrows(IllegalArgumentException.class, () -> Webhook.parse(payload, header, SECRET, null));
        assertThrows(IllegalArgumentException.class, () -> Webhook.parse(payload, header, SECRET, ""));
        assertThrows(IllegalArgumentException.class, () -> Webhook.sign(payload, " "));
        assertThrows(IllegalArgumentException.class, () -> Webhook.sign(payload, (String) null));
        assertThrows(IllegalArgumentException.class, () -> Webhook.sign((String) null, SECRET));
        assertThrows(IllegalArgumentException.class, () -> Webhook.sign(payload, SECRET, (Instant) null));
        assertThrows(IllegalArgumentException.class, () -> Webhook.sign((byte[]) null, SECRET, Instant.now()));
        assertThrows(IllegalArgumentException.class, () -> Webhook.sign(payload.getBytes(StandardCharsets.UTF_8), SECRET, null));
    }

    @Test
    void refusesAToleranceThatIsMissingOrNegative() {
        String payload = Fixtures.eventJson();
        String header = Webhook.sign(payload, SECRET);

        assertThrows(IllegalArgumentException.class, () -> Webhook.parse(payload, header, (Duration) null, SECRET));
        assertThrows(IllegalArgumentException.class,
                () -> Webhook.parse(payload, header, Duration.ofSeconds(-1), SECRET));
        assertThrows(IllegalArgumentException.class, () -> Webhook.parse((String) null, header, SECRET));
        assertThrows(IllegalArgumentException.class, () -> Webhook.parse((byte[]) null, header, SECRET));
        assertThrows(IllegalArgumentException.class, () -> Webhook.parse((byte[]) null, header, Duration.ofSeconds(1), SECRET));
        String tenSecondsAgo = Webhook.sign(payload, SECRET, Instant.now().minusSeconds(10));
        assertThrows(SignatureException.class, () -> Webhook.parse(payload, tenSecondsAgo, Duration.ZERO, SECRET));
    }

    @Test
    void refusesAValidlySignedBodyThatIsNotAnEvent() {
        String notJson = "not json";
        String notAnEvent = "{\"id\":\"evt_1\"}";

        assertThrows(JsonException.class,
                () -> Webhook.parse(notJson, Webhook.sign(notJson, SECRET), SECRET));
        assertThrows(JsonException.class,
                () -> Webhook.parse(notAnEvent, Webhook.sign(notAnEvent, SECRET), SECRET));
    }

    @Test
    void signsTextAsUtf8AndKeepsUnknownEventTypes() throws Exception {
        Map<String, Object> raw = Fixtures.with(Fixtures.event(), "type", "payment.something_new", "note", "café 😀");
        String payload = Json.write(raw);
        String header = Webhook.sign(payload, SECRET);

        Event event = Webhook.parse(payload.getBytes(StandardCharsets.UTF_8), header, SECRET);

        assertEquals("payment.something_new", event.type().id());
        assertTrue(event.type().known().isEmpty());
        assertEquals("café 😀", event.raw().get("note"));
    }
}
