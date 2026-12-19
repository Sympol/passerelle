package co.nativia.passerelle.http;

/** The HTTP methods this client sends. */
public enum HttpMethod {

    /** Reads something. Safe to try again. */
    GET,

    /** Asks for something to happen. Always sent with an idempotency key, so it is safe to try again. */
    POST
}
