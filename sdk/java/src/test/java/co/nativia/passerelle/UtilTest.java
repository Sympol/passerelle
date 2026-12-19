package co.nativia.passerelle;

import co.nativia.passerelle.util.Dates;
import co.nativia.passerelle.util.Hex;
import co.nativia.passerelle.util.Preconditions;
import co.nativia.passerelle.util.Urls;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeParseException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;

class UtilTest {

    @Test
    void requiresValuesThatAreNotNull() {
        String value = "x";
        assertSame(value, Preconditions.requireNonNull(value, "value"));
        IllegalArgumentException nullValue = assertThrows(
                IllegalArgumentException.class, () -> Preconditions.requireNonNull(null, "value"));
        assertEquals("value must not be null", nullValue.getMessage());
    }

    @Test
    void requiresTextThatIsNotNullOrBlank() {
        assertEquals("x", Preconditions.requireNonBlank("x", "name"));
        assertThrows(IllegalArgumentException.class, () -> Preconditions.requireNonBlank(null, "name"));
        assertThrows(IllegalArgumentException.class, () -> Preconditions.requireNonBlank("   ", "name"));
        assertThrows(IllegalArgumentException.class, () -> Preconditions.requireNonBlank("", "name"));
    }

    @Test
    void requiresPositiveNumbers() {
        assertEquals(5L, Preconditions.requirePositive(5L, "count"));
        IllegalArgumentException zero = assertThrows(
                IllegalArgumentException.class, () -> Preconditions.requirePositive(0L, "count"));
        assertEquals("count must be greater than 0, got 0", zero.getMessage());
        assertThrows(IllegalArgumentException.class, () -> Preconditions.requirePositive(-1L, "count"));
    }

    @Test
    void requiresAtLeastAFloor() {
        assertEquals(3, Preconditions.requireAtLeast(3, 3, "limit"));
        assertThrows(IllegalArgumentException.class, () -> Preconditions.requireAtLeast(2, 3, "limit"));
    }

    @Test
    void requiresPositiveDurations() {
        Duration one = Duration.ofMillis(1);
        assertSame(one, Preconditions.requirePositive(one, "timeout"));
        assertThrows(IllegalArgumentException.class, () -> Preconditions.requirePositive((Duration) null, "timeout"));
        assertThrows(IllegalArgumentException.class, () -> Preconditions.requirePositive(Duration.ZERO, "timeout"));
        assertThrows(IllegalArgumentException.class, () -> Preconditions.requirePositive(Duration.ofMillis(-5), "timeout"));
    }

    @Test
    void encodesEveryReservedCharacterAndKeepsTheUnreservedOnes() {
        assertEquals("AZaz09-._~", Urls.encodePathSegment("AZaz09-._~"));
        assertEquals("a%20b%2Fc%3Fd%23e%26f", Urls.encodePathSegment("a b/c?d#e&f"));
        assertEquals("%C3%A9t%C3%A9", Urls.encodeQueryValue("été"));
        assertEquals("%F0%9F%98%80", Urls.encodeQueryValue("😀"));
        assertEquals("", Urls.encodeQueryValue(""));
        assertThrows(IllegalArgumentException.class, () -> Urls.encodePathSegment(null));
        assertThrows(IllegalArgumentException.class, () -> Urls.encodeQueryValue(null));
    }

    @Test
    void readsAndWritesTheIsoInstantsOfTheApi() {
        Instant instant = Instant.parse("2026-12-16T09:05:00Z");
        assertEquals(instant, Dates.parse("2026-12-16T09:05:00.000Z"));
        assertEquals(instant, Dates.parse("2026-12-16T11:05:00+02:00"));
        assertEquals("2026-12-16T09:05:00Z", Dates.format(instant));
        assertThrows(DateTimeParseException.class, () -> Dates.parse("not a date"));
        assertThrows(DateTimeParseException.class, () -> Dates.parse("2026-12-16"));
        assertThrows(IllegalArgumentException.class, () -> Dates.parse(null));
        assertThrows(IllegalArgumentException.class, () -> Dates.parse(" "));
        assertThrows(IllegalArgumentException.class, () -> Dates.format(null));
    }

    @Test
    void writesBytesAsLowercaseHex() {
        assertEquals("", Hex.encode(new byte[0]));
        assertEquals("000f107fff", Hex.encode(new byte[] {0, 15, 16, 127, -1}));
        assertEquals("00ff", Hex.encode(new byte[] {0, (byte) 0xff}));
        assertThrows(IllegalArgumentException.class, () -> Hex.encode(null));
    }
}
