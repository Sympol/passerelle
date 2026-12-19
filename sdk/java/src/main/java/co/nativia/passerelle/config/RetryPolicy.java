package co.nativia.passerelle.config;

import co.nativia.passerelle.util.Preconditions;

import java.time.Duration;
import java.util.Random;
import java.util.function.IntPredicate;

/**
 * How many times a call is tried again, and how long to wait in between.
 *
 * <p>Immutable. {@link #none()} by default: a client only retries when you ask it to. Retrying is
 * safe here because every call that creates something carries an idempotency key, so trying again
 * never pays twice, but a client that stays out of the way until asked is easier to reason about.
 *
 * <p>{@link #standard()} retries a lost connection and a server that answered 5xx or 429, with an
 * exponential backoff and a little jitter so a fleet of clients does not come back in lockstep.
 */
public final class RetryPolicy {

    private final int maxAttempts;
    private final Duration initialBackoff;
    private final double multiplier;
    private final Duration maxBackoff;
    private final double jitter;
    private final boolean retryOnNetwork;
    private final IntPredicate retryOnStatus;

    private RetryPolicy(Builder builder) {
        this.maxAttempts = builder.maxAttempts;
        this.initialBackoff = builder.initialBackoff;
        this.multiplier = builder.multiplier;
        this.maxBackoff = builder.maxBackoff;
        this.jitter = builder.jitter;
        this.retryOnNetwork = builder.retryOnNetwork;
        this.retryOnStatus = builder.retryOnStatus;
    }

    /**
     * Returns a policy that never tries a call again: one attempt, then the failure is yours.
     *
     * @return a policy that never tries a call again: one attempt, then the failure is yours
     */
    public static RetryPolicy none() {
        return builder().maxAttempts(1).retryOnNetwork(false).retryOnStatus(status -> false).build();
    }

    /**
     * Returns the standard policy: three attempts, an exponential backoff from 200 ms up to 5 s, a quarter
     * of jitter, and a retry on a lost connection or on 5xx and 429.
     *
     * @return three attempts, an exponential backoff from 200 ms up to 5 s, a quarter of jitter, and
     *         a retry on a lost connection or on 5xx and 429
     */
    public static RetryPolicy standard() {
        return builder().build();
    }

    /**
     * Returns a builder, already set to the {@link #standard()} values.
     *
     * @return a builder, already set to the {@link #standard()} values
     */
    public static Builder builder() {
        return new Builder();
    }

    /**
     * Returns how many times a call is tried at most, at least 1.
     *
     * @return how many times a call is tried at most, at least 1
     */
    public int maxAttempts() {
        return maxAttempts;
    }

    /**
     * Returns whether a connection that did not answer is tried again.
     *
     * @return whether a connection that did not answer is tried again
     */
    public boolean retryOnNetwork() {
        return retryOnNetwork;
    }

    /**
     * Returns whether a status is tried again.
     *
     * @param status the HTTP status
     * @return whether a status is tried again
     */
    public boolean retryOnStatus(int status) {
        return retryOnStatus.test(status);
    }

    /**
     * The wait before attempt {@code attempt + 1}.
     *
     * @param attempt the attempt that just failed, from 1
     * @param random  the source of jitter
     * @return the duration to sleep
     */
    public Duration backoff(int attempt, Random random) {
        Preconditions.requireAtLeast(attempt, 1, "attempt");
        Preconditions.requireNonNull(random, "random");
        long base = initialBackoff.toMillis();
        double grown = base * Math.pow(multiplier, Math.max(0, attempt - 1));
        long capped = Math.min((long) grown, maxBackoff.toMillis());
        double spread = 1 - jitter + 2 * jitter * random.nextDouble();
        return Duration.ofMillis(Math.max(1L, (long) (capped * spread)));
    }

    /** Builds a {@link RetryPolicy}. */
    public static final class Builder {

        private int maxAttempts = 3;
        private Duration initialBackoff = Duration.ofMillis(200);
        private double multiplier = 2.0;
        private Duration maxBackoff = Duration.ofSeconds(5);
        private double jitter = 0.25;
        private boolean retryOnNetwork = true;
        private IntPredicate retryOnStatus = status -> status == 429 || status >= 500;

        private Builder() {
        }

        /**
         * Sets the total number of attempts, at least 1.
         *
         * @param maxAttempts the total number of attempts, at least 1
         * @return this builder
         */
        public Builder maxAttempts(int maxAttempts) {
            this.maxAttempts = Preconditions.requireAtLeast(maxAttempts, 1, "maxAttempts");
            return this;
        }

        /**
         * Sets the wait before the second attempt.
         *
         * @param initialBackoff the wait before the second attempt
         * @return this builder
         */
        public Builder initialBackoff(Duration initialBackoff) {
            this.initialBackoff = Preconditions.requirePositive(initialBackoff, "initialBackoff");
            return this;
        }

        /**
         * Sets how much longer each wait gets.
         *
         * @param multiplier how much longer each wait gets
         * @return this builder
         */
        public Builder multiplier(double multiplier) {
            if (!(multiplier >= 1)) {
                throw new IllegalArgumentException("multiplier must be at least 1, got " + multiplier);
            }
            this.multiplier = multiplier;
            return this;
        }

        /**
         * Sets the longest a wait can get.
         *
         * @param maxBackoff the longest a wait can get
         * @return this builder
         */
        public Builder maxBackoff(Duration maxBackoff) {
            this.maxBackoff = Preconditions.requirePositive(maxBackoff, "maxBackoff");
            return this;
        }

        /**
         * Sets the share of the wait that is random, between 0 and 1.
         *
         * @param jitter the share of the wait that is random, between 0 and 1
         * @return this builder
         */
        public Builder jitter(double jitter) {
            if (!(jitter >= 0 && jitter <= 1)) {
                throw new IllegalArgumentException("jitter must be between 0 and 1, got " + jitter);
            }
            this.jitter = jitter;
            return this;
        }

        /**
         * Sets whether a connection that did not answer is tried again.
         *
         * @param retryOnNetwork whether a connection that did not answer is tried again
         * @return this builder
         */
        public Builder retryOnNetwork(boolean retryOnNetwork) {
            this.retryOnNetwork = retryOnNetwork;
            return this;
        }

        /**
         * Sets which HTTP statuses are tried again.
         *
         * @param retryOnStatus which HTTP statuses are tried again
         * @return this builder
         */
        public Builder retryOnStatus(IntPredicate retryOnStatus) {
            this.retryOnStatus = Preconditions.requireNonNull(retryOnStatus, "retryOnStatus");
            return this;
        }

        /**
         * Returns the policy.
         *
         * @return the policy
         */
        public RetryPolicy build() {
            return new RetryPolicy(this);
        }
    }
}
