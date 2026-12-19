package co.nativia.passerelle.error;

/**
 * A webhook did not come from your Passerelle server, or it is too old to be trusted.
 *
 * <p>It does not extend {@link PasserelleException}: nothing was called here. Answer {@code 400} to
 * the caller and ignore the body, the way {@link co.nativia.passerelle.Webhook} documents.
 */
public final class SignatureException extends Exception {

    private static final long serialVersionUID = 1L;

    /**
     * Creates the failure of a webhook check.
     *
     * @param message what is wrong with the signature
     */
    public SignatureException(String message) {
        super(message);
    }
}
