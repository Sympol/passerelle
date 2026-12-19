package co.nativia.passerelle.util;

/** The bytes read were not JSON, or the JSON was malformed or of an unexpected shape. */
public final class JsonException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    /**
     * Creates the failure of a JSON read.
     *
     * @param message what could not be read
     */
    public JsonException(String message) {
        super(message);
    }
}
