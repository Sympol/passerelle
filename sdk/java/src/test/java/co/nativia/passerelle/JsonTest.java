package co.nativia.passerelle;

import co.nativia.passerelle.util.Json;
import co.nativia.passerelle.util.JsonException;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class JsonTest {

    @Test
    void readsEveryShapeJsonHas() {
        Map<String, Object> value = Json.parseObject("{"
                + "\"object\":{\"k\":\"v\",\"n\":2},"
                + "\"array\":[1,\"x\",true,null],"
                + "\"text\":\"a\","
                + "\"whole\":42,"
                + "\"fraction\":1.5,"
                + "\"yes\":true,"
                + "\"no\":false,"
                + "\"nothing\":null"
                + "}");

        assertEquals(Arrays.asList("object", "array", "text", "whole", "fraction", "yes", "no", "nothing"),
                new ArrayList<>(value.keySet()), "the order of the text is kept");
        assertEquals(Map.of("k", "v", "n", 2L), value.get("object"));
        assertEquals(Arrays.asList(1L, "x", true, null), value.get("array"));
        assertEquals("a", value.get("text"));
        assertInstanceOf(Long.class, value.get("whole"));
        assertEquals(42L, value.get("whole"));
        assertInstanceOf(Double.class, value.get("fraction"));
        assertEquals(1.5, value.get("fraction"));
        assertEquals(Boolean.TRUE, value.get("yes"));
        assertEquals(Boolean.FALSE, value.get("no"));
        assertTrue(value.containsKey("nothing"));
        assertNull(value.get("nothing"));
    }

    @Test
    void readsARootValueThatIsNotAnObject() {
        assertEquals(List.of(1L, 2L), Json.parse("[1,2]"));
        assertEquals("text", Json.parse(" \"text\" "));
        assertNull(Json.parse("null"));
        assertEquals(7L, Json.parse("7"));
    }

    @Test
    void readsAllTheEscapesAStringCanCarry() {
        String value = (String) Json.parse("\"\\\"\\\\\\/\\b\\f\\n\\r\\t\\u0041\\u00e9\"");
        assertEquals("\"\\/\b\f\n\r\tAé", value);
    }

    @Test
    void writesAndReadsBackEveryKindOfText() {
        String original = "quote \" backslash \\ slash / newline \n tab \t backspace \b formfeed \f cr \r"
                + " control \u0001 é 😀";
        String written = Json.write(original);

        assertTrue(written.contains("\\u0001"), "a control character is escaped");
        assertEquals(original, Json.parse(written));
    }

    @Test
    void writesEveryNumberTheWayJsonReadsIt() {
        assertEquals("5", Json.write(5L));
        assertEquals("-2", Json.write(-2));
        assertEquals("2", Json.write(2.0));
        assertEquals("2.5", Json.write(2.5));
        assertEquals("1.5", Json.write(1.5f));
        assertEquals(1e20, Json.parse(Json.write(1e20)));
        assertEquals("true", Json.write(Boolean.TRUE));
        assertEquals("false", Json.write(Boolean.FALSE));
        assertEquals("null", Json.write(null));
        assertEquals("\"c\"", Json.write('c'));
    }

    @Test
    void writesObjectsArraysAndNulls() {
        Map<String, Object> value = new LinkedHashMap<>();
        value.put("list", Arrays.asList(1L, null, "x"));
        value.put("map", Collections.singletonMap("k", true));
        value.put("nothing", null);

        String written = Json.write(value);

        assertEquals("{\"list\":[1,null,\"x\"],\"map\":{\"k\":true},\"nothing\":null}", written);
        assertEquals(value, Json.parse(written));
    }

    @Test
    void refusesWhatJsonCannotCarry() {
        assertThrows(JsonException.class, () -> Json.write(new Object()));
        assertThrows(JsonException.class, () -> Json.write(Double.NaN));
        assertThrows(JsonException.class, () -> Json.write(Double.POSITIVE_INFINITY));
        assertThrows(JsonException.class, () -> Json.write(Collections.singletonMap(1, "x")));
        assertThrows(JsonException.class, () -> Json.write(Map.of("k", new Object())));
        assertThrows(JsonException.class, () -> Json.write(Arrays.asList(new Object())));
        assertThrows(JsonException.class, () -> Json.write(Map.of("k", "v", "o", new Object())));
    }

    @Test
    void refusesTextThatIsNotOneWholeJsonValue() {
        String[] invalid = {
                "", "   ", "{", "{\"a\":}", "{\"a\":1,}", "{\"a\" 1}", "{\"a\":1", "{\"a\":1 \"b\":2}",
                "{a:1}", "[1,]", "[1 2]", "[1", "\"abc", "\"abc\\", "\"\\q\"", "\"\\u12\"", "\"\\uZZZZ\"",
                "tru", "nul", "1 2", "{} trailing", "1e", "-", "NaN", "[]]", "{\"a\":1,\"b\"}"
        };
        for (String text : invalid) {
            assertThrows(JsonException.class, () -> Json.parse(text), "should refuse: " + text);
        }
    }

    @Test
    void refusesAnEmptyReadAndANonObjectWhereAnObjectIsExpected() {
        assertThrows(JsonException.class, () -> Json.parse(""));
        assertThrows(JsonException.class, () -> Json.parseObject("[1]"));
        assertThrows(JsonException.class, () -> Json.parseObject("\"text\""));
        assertThrows(IllegalArgumentException.class, () -> Json.parse(null));
        assertThrows(IllegalArgumentException.class, () -> Json.parseObject(null));
    }

    @Test
    void readsFieldsWithTheRightTypeOrNothing() {
        Map<String, Object> value = Json.parseObject("{"
                + "\"s\":\"x\",\"n\":3,\"b\":true,\"o\":{\"k\":\"v\"},\"a\":[1],"
                + "\"m\":{\"a\":\"b\",\"c\":2,\"d\":null}"
                + "}");

        assertEquals("x", Json.str(value, "s"));
        assertNull(Json.str(value, "n"));
        assertNull(Json.str(value, "missing"));
        assertNull(Json.str(null, "s"));
        assertEquals("x", Json.requireString(value, "s"));
        assertThrows(JsonException.class, () -> Json.requireString(value, "n"));
        assertThrows(JsonException.class, () -> Json.requireString(value, "missing"));
        assertThrows(JsonException.class, () -> Json.requireString(null, "s"));
        assertThrows(JsonException.class, () -> Json.requireString("text", "s"));

        assertEquals(3L, Json.number(value, "n"));
        assertThrows(JsonException.class, () -> Json.number(value, "s"));
        assertThrows(JsonException.class, () -> Json.number(value, "missing"));

        assertTrue(Json.bool(value, "b"));
        assertFalse(Json.bool(value, "s"));
        assertFalse(Json.bool(value, "missing"));
        assertFalse(Json.bool(null, "b"));

        assertEquals(Map.of("k", "v"), Json.object(value, "o"));
        assertNull(Json.object(value, "s"));
        assertNull(Json.object(value, "missing"));
        assertNull(Json.object(null, "o"));

        assertEquals(List.of(1L), Json.array(value, "a"));
        assertNull(Json.array(value, "s"));
        assertNull(Json.array(null, "a"));
    }

    @Test
    void readsATextToTextMapAndMakesItReadOnly() {
        Map<String, Object> value = Json.parseObject("{\"m\":{\"a\":\"b\",\"c\":2,\"d\":null}}");

        Map<String, String> metadata = Json.stringMap(value, "m");

        assertEquals("b", metadata.get("a"));
        assertEquals("2", metadata.get("c"));
        assertTrue(metadata.containsKey("d"));
        assertNull(metadata.get("d"));
        assertThrows(UnsupportedOperationException.class, () -> metadata.put("x", "y"));
        assertTrue(Json.stringMap(value, "missing").isEmpty());
        assertTrue(Json.stringMap(value, "not-an-object").isEmpty());
        assertTrue(Json.stringMap(null, "m").isEmpty());
        assertTrue(Json.stringMap(Json.parseObject("{\"m\":{}}"), "m").isEmpty());
    }
}
