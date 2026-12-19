package co.nativia.passerelle.logging;

/** How loud the client is. Ordered from the most detailed to the most severe. */
public enum LogLevel {

    /** Every request and response, including the redacted headers. */
    DEBUG,

    /** A call that went through, with its status and duration. */
    INFO,

    /** A call that was refused, or a connection that did not answer. */
    WARN,

    /** Something the client could not make sense of. */
    ERROR
}
