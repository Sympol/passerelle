package co.nativia.passerelle.util;

import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The JSON codec the client runs on: {@link #parse(String)} and {@link #write(Object)}.
 *
 * <p>It is small on purpose. It reads the shapes the API sends (objects, arrays, strings, integers,
 * booleans and {@code null}) and writes the same, so the client needs no JSON library and can be
 * dropped into any project without pulling a dependency in. Objects keep their order, so a payload
 * read and written again comes out byte for byte the same.
 *
 * <p>Numbers with a fractional part become {@link Double}; the rest become {@link Long}, which is
 * what amounts and their minor units are.
 */
public final class Json {

    private Json() {
    }

    /**
     * Reads a JSON value.
     *
     * @param text the JSON text, not {@code null}
     * @return a {@link Map}, a {@link List}, a {@link String}, a {@link Long}, a {@link Double}, a
     *         {@link Boolean} or {@code null}
     * @throws JsonException when the text is not one whole JSON value
     */
    public static Object parse(String text) {
        Preconditions.requireNonNull(text, "text");
        Parser parser = new Parser(text);
        Object value = parser.readValue();
        parser.skipWhitespace();
        if (!parser.atEnd()) {
            throw new JsonException("trailing text after the JSON value at " + parser.position());
        }
        return value;
    }

    /**
     * Reads a JSON object.
     *
     * @param text the JSON text, not {@code null}
     * @return the object as a map, in the order of the text
     * @throws JsonException when the text is not a JSON object
     */
    @SuppressWarnings("unchecked")
    public static Map<String, Object> parseObject(String text) {
        Object value = parse(text);
        if (!(value instanceof Map)) {
            throw new JsonException("the JSON is not an object");
        }
        return (Map<String, Object>) value;
    }

    /**
     * Writes a JSON value.
     *
     * @param value a {@link Map}, a {@link Collection}, a {@link String}, a {@link Boolean}, a
     *              {@link Number}, a {@link Character} or {@code null}
     * @return the JSON text
     * @throws JsonException when the value holds something JSON cannot carry
     */
    public static String write(Object value) {
        StringBuilder out = new StringBuilder();
        writeValue(out, value);
        return out.toString();
    }

    /**
     * Reads a text field.
     *
     * @param container the parsed object, may be {@code null}
     * @param key       the field name
     * @return the text, or {@code null} when the field is missing or not text
     */
    public static String str(Object container, String key) {
        Object value = field(container, key);
        return value instanceof String ? (String) value : null;
    }

    /**
     * Reads a text field that the API always sends.
     *
     * @param container the parsed object
     * @param key       the field name
     * @return the text
     * @throws JsonException when the field is missing or not text
     */
    public static String requireString(Object container, String key) {
        Object value = field(container, key);
        if (value instanceof String) {
            return (String) value;
        }
        throw new JsonException("field \"" + key + "\" is missing, or is not text");
    }

    /**
     * Reads a whole-number field.
     *
     * @param container the parsed object
     * @param key       the field name
     * @return the number
     * @throws JsonException when the field is missing or not a number
     */
    public static long number(Object container, String key) {
        Object value = field(container, key);
        if (value instanceof Number) {
            return ((Number) value).longValue();
        }
        throw new JsonException("field \"" + key + "\" is missing, or is not a number");
    }

    /**
     * Reads a boolean field.
     *
     * @param container the parsed object, may be {@code null}
     * @param key       the field name
     * @return the boolean, or {@code false} when the field is missing or not a boolean
     */
    public static boolean bool(Object container, String key) {
        return Boolean.TRUE.equals(field(container, key));
    }

    /**
     * Reads an object field.
     *
     * @param container the parsed object, may be {@code null}
     * @param key       the field name
     * @return the nested object, or {@code null} when the field is missing or not an object
     */
    @SuppressWarnings("unchecked")
    public static Map<String, Object> object(Object container, String key) {
        Object value = field(container, key);
        return value instanceof Map ? (Map<String, Object>) value : null;
    }

    /**
     * Reads an array field.
     *
     * @param container the parsed object, may be {@code null}
     * @param key       the field name
     * @return the array, or {@code null} when the field is missing or not an array
     */
    @SuppressWarnings("unchecked")
    public static List<Object> array(Object container, String key) {
        Object value = field(container, key);
        return value instanceof List ? (List<Object>) value : null;
    }

    /**
     * Reads a text-to-text object field, as {@code metadata} is.
     *
     * @param container the parsed object, may be {@code null}
     * @param key       the field name
     * @return the pairs, empty when the field is absent
     */
    public static Map<String, String> stringMap(Object container, String key) {
        Map<String, Object> nested = object(container, key);
        if (nested == null || nested.isEmpty()) {
            return Collections.emptyMap();
        }
        Map<String, String> out = new LinkedHashMap<>();
        for (Map.Entry<String, Object> entry : nested.entrySet()) {
            Object value = entry.getValue();
            out.put(entry.getKey(), value == null ? null : String.valueOf(value));
        }
        return Collections.unmodifiableMap(out);
    }

    private static Object field(Object container, String key) {
        return container instanceof Map ? ((Map<?, ?>) container).get(key) : null;
    }

    private static void writeValue(StringBuilder out, Object value) {
        if (value == null) {
            out.append("null");
        } else if (value instanceof String || value instanceof Character) {
            writeString(out, value.toString());
        } else if (value instanceof Boolean) {
            out.append(((Boolean) value).booleanValue() ? "true" : "false");
        } else if (value instanceof Number) {
            writeNumber(out, (Number) value);
        } else if (value instanceof Map) {
            writeObject(out, (Map<?, ?>) value);
        } else if (value instanceof Collection) {
            writeArray(out, (Collection<?>) value);
        } else {
            throw new JsonException("cannot write a " + value.getClass().getName() + " as JSON");
        }
    }

    private static void writeNumber(StringBuilder out, Number value) {
        if (value instanceof Double || value instanceof Float) {
            double number = value.doubleValue();
            if (Double.isNaN(number) || Double.isInfinite(number)) {
                throw new JsonException("cannot write " + number + " as JSON");
            }
            if (number == Math.rint(number) && Math.abs(number) < 1e15) {
                out.append((long) number);
                return;
            }
            out.append(number);
            return;
        }
        out.append(value.longValue());
    }

    private static void writeObject(StringBuilder out, Map<?, ?> value) {
        out.append('{');
        boolean first = true;
        for (Map.Entry<?, ?> entry : value.entrySet()) {
            if (!(entry.getKey() instanceof String)) {
                throw new JsonException("a JSON object key must be text, got " + entry.getKey());
            }
            if (!first) {
                out.append(',');
            }
            first = false;
            writeString(out, (String) entry.getKey());
            out.append(':');
            writeValue(out, entry.getValue());
        }
        out.append('}');
    }

    private static void writeArray(StringBuilder out, Collection<?> value) {
        out.append('[');
        boolean first = true;
        for (Object item : value) {
            if (!first) {
                out.append(',');
            }
            first = false;
            writeValue(out, item);
        }
        out.append(']');
    }

    private static void writeString(StringBuilder out, String value) {
        out.append('"');
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            switch (c) {
                case '"':
                    out.append("\\\"");
                    break;
                case '\\':
                    out.append("\\\\");
                    break;
                case '\b':
                    out.append("\\b");
                    break;
                case '\f':
                    out.append("\\f");
                    break;
                case '\n':
                    out.append("\\n");
                    break;
                case '\r':
                    out.append("\\r");
                    break;
                case '\t':
                    out.append("\\t");
                    break;
                default:
                    if (c < 0x20) {
                        out.append(String.format("\\u%04x", (int) c));
                    } else {
                        out.append(c);
                    }
            }
        }
        out.append('"');
    }

    /** A reader over the text, one value at a time. */
    private static final class Parser {

        private final String text;
        private int index;

        private Parser(String text) {
            this.text = text;
        }

        private Object readValue() {
            skipWhitespace();
            if (atEnd()) {
                throw new JsonException("no JSON value to read");
            }
            char c = text.charAt(index);
            switch (c) {
                case '{':
                    return readObject();
                case '[':
                    return readArray();
                case '"':
                    return readString();
                case 't':
                    expect("true");
                    return Boolean.TRUE;
                case 'f':
                    expect("false");
                    return Boolean.FALSE;
                case 'n':
                    expect("null");
                    return null;
                default:
                    return readNumber();
            }
        }

        private Map<String, Object> readObject() {
            Map<String, Object> out = new LinkedHashMap<>();
            index++;
            skipWhitespace();
            if (peek() == '}') {
                index++;
                return out;
            }
            while (true) {
                skipWhitespace();
                if (peek() != '"') {
                    throw new JsonException("an object key must be text at " + index);
                }
                String key = readString();
                skipWhitespace();
                if (peek() != ':') {
                    throw new JsonException("expected ':' at " + index);
                }
                index++;
                out.put(key, readValue());
                skipWhitespace();
                char c = peek();
                index++;
                if (c == '}') {
                    return out;
                }
                if (c != ',') {
                    throw new JsonException("expected ',' or '}' at " + (index - 1));
                }
            }
        }

        private List<Object> readArray() {
            List<Object> out = new java.util.ArrayList<>();
            index++;
            skipWhitespace();
            if (peek() == ']') {
                index++;
                return out;
            }
            while (true) {
                out.add(readValue());
                skipWhitespace();
                char c = peek();
                index++;
                if (c == ']') {
                    return out;
                }
                if (c != ',') {
                    throw new JsonException("expected ',' or ']' at " + (index - 1));
                }
            }
        }

        private String readString() {
            index++;
            StringBuilder out = new StringBuilder();
            while (true) {
                if (atEnd()) {
                    throw new JsonException("the text ends inside a string");
                }
                char c = text.charAt(index++);
                if (c == '"') {
                    return out.toString();
                }
                if (c != '\\') {
                    out.append(c);
                    continue;
                }
                if (atEnd()) {
                    throw new JsonException("the text ends inside an escape");
                }
                char escape = text.charAt(index++);
                switch (escape) {
                    case '"':
                        out.append('"');
                        break;
                    case '\\':
                        out.append('\\');
                        break;
                    case '/':
                        out.append('/');
                        break;
                    case 'b':
                        out.append('\b');
                        break;
                    case 'f':
                        out.append('\f');
                        break;
                    case 'n':
                        out.append('\n');
                        break;
                    case 'r':
                        out.append('\r');
                        break;
                    case 't':
                        out.append('\t');
                        break;
                    case 'u':
                        out.append(readUnicode());
                        break;
                    default:
                        throw new JsonException("unknown escape \\" + escape + " at " + (index - 1));
                }
            }
        }

        private char readUnicode() {
            if (index + 4 > text.length()) {
                throw new JsonException("the text ends inside a \\u escape");
            }
            String hex = text.substring(index, index + 4);
            try {
                char value = (char) Integer.parseInt(hex, 16);
                index += 4;
                return value;
            } catch (NumberFormatException notHex) {
                throw new JsonException("\\u" + hex + " is not four hexadecimal digits");
            }
        }

        private Object readNumber() {
            int start = index;
            boolean fractional = false;
            while (!atEnd()) {
                char c = text.charAt(index);
                if (c == '-' || c == '+' || (c >= '0' && c <= '9')) {
                    index++;
                } else if (c == '.' || c == 'e' || c == 'E') {
                    fractional = true;
                    index++;
                } else {
                    break;
                }
            }
            String number = text.substring(start, index);
            if (number.isEmpty()) {
                throw new JsonException("a value must start with a number at " + start);
            }
            try {
                if (!fractional) {
                    return Long.valueOf(Long.parseLong(number));
                }
                return Double.valueOf(Double.parseDouble(number));
            } catch (NumberFormatException malformed) {
                throw new JsonException("not a number: " + number);
            }
        }

        private void expect(String literal) {
            if (!text.startsWith(literal, index)) {
                throw new JsonException("expected " + literal + " at " + index);
            }
            index += literal.length();
        }

        private char peek() {
            if (atEnd()) {
                throw new JsonException("the text ends before the value did");
            }
            return text.charAt(index);
        }

        private void skipWhitespace() {
            while (!atEnd()) {
                char c = text.charAt(index);
                if (c == ' ' || c == '\t' || c == '\n' || c == '\r') {
                    index++;
                } else {
                    return;
                }
            }
        }

        private boolean atEnd() {
            return index >= text.length();
        }

        private int position() {
            return index;
        }
    }
}
