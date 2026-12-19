package co.nativia.passerelle.logging;

/** Writes nothing. The default, so a client that is not asked to log is quiet. */
public final class NoopLogger implements PasserelleLogger {

    /** The one instance to share. */
    public static final NoopLogger INSTANCE = new NoopLogger();

    private NoopLogger() {
    }

    @Override
    public void log(LogEvent event) {
        // On purpose: nothing to write.
    }

    @Override
    public boolean isEnabled(LogLevel level) {
        return false;
    }
}
