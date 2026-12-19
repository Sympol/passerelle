package co.nativia.passerelle.request;

import co.nativia.passerelle.error.NetworkException;

import java.time.Duration;

/**
 * Waits between two attempts.
 *
 * <p>{@link #REAL} really sleeps, the way a client does. A test hands its own to run without
 * waiting, and to see how long the client would have waited.
 */
@FunctionalInterface
public interface Sleeper {

    /** The one a client uses: {@link Thread#sleep(long)}. */
    Sleeper REAL = duration -> {
        try {
            Thread.sleep(duration.toMillis());
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new NetworkException("interrupted while waiting to try again", null, interrupted);
        }
    };

    /**
     * Waits between two attempts.
     *
     * @param duration how long to wait, always positive
     * @throws NetworkException when the thread was interrupted while waiting; the interrupt flag
     *                          is set again before this is thrown
     */
    void sleep(Duration duration) throws NetworkException;
}
