package co.nativia.passerelle.response;

import co.nativia.passerelle.error.ApiException;
import co.nativia.passerelle.error.ErrorType;
import co.nativia.passerelle.http.HttpResponse;
import co.nativia.passerelle.model.Checkout;
import co.nativia.passerelle.model.ConfiguredOperator;
import co.nativia.passerelle.model.Scenario;
import co.nativia.passerelle.model.Transaction;
import co.nativia.passerelle.model.Transition;
import co.nativia.passerelle.util.Json;
import co.nativia.passerelle.util.JsonException;
import co.nativia.passerelle.util.Preconditions;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;

/**
 * The response layer. It does two things: {@link #object(HttpResponse, String, String)} checks the
 * status and parses the JSON, and the typed methods turn that object into the model the call
 * returns.
 *
 * <p>A 2xx answer becomes the object asked for. Anything else becomes an {@link ApiException}
 * carrying the status, the {@link ErrorType} when Passerelle named one, and the parsed error body.
 * A refusal that did not come from Passerelle (a proxy, a load balancer) keeps its raw type as text.
 */
public final class ResponseDecoder {

    private ResponseDecoder() {
    }

    /**
     * Checks the status and reads the JSON object the call answered.
     *
     * @param response       what the server answered
     * @param requestLine    e.g. {@code POST https://pay.example/v1/payments}, for the message of a
     *                       refusal that carried no body
     * @param idempotencyKey the key the call was sent with, or {@code null}
     * @return the parsed object
     * @throws ApiException when the status is not 2xx, or the body is not the JSON object expected
     */
    public static Map<String, Object> object(HttpResponse response, String requestLine, String idempotencyKey)
            throws ApiException {
        Preconditions.requireNonNull(response, "response");
        int status = response.status();
        Map<String, Object> data = parse(response);
        if (status >= 200 && status < 300 && data != null) {
            return data;
        }
        Map<String, Object> error = errorOf(data);
        String type = Json.str(error, "type");
        String message = Json.str(error, "message");
        throw new ApiException(
                message != null ? message : requestLine + ": HTTP " + status + ", not an answer from Passerelle",
                status,
                ErrorType.parse(type).orElse(null),
                type,
                Json.str(error, "param"),
                idempotencyKey,
                error);
    }

    /**
     * Returns the transaction.
     *
     * @param body the parsed answer
     * @return the transaction
     */
    public static Transaction transaction(Map<String, Object> body) {
        return Transaction.fromMap(Preconditions.requireNonNull(body, "body"));
    }

    /**
     * Returns the transactions, in the order the server sent them.
     *
     * @param body the parsed answer, holding a {@code data} array
     * @return the transactions, in the order the server sent them
     */
    public static List<Transaction> transactions(Map<String, Object> body) {
        List<Object> items = dataOf(body);
        List<Transaction> out = new ArrayList<>(items.size());
        for (Object item : items) {
            out.add(Transaction.fromMap(objectOf(item)));
        }
        return Collections.unmodifiableList(out);
    }

    /**
     * Returns the transitions, oldest first.
     *
     * @param body the parsed answer, holding a {@code data} array
     * @return the transitions, oldest first
     */
    public static List<Transition> transitions(Map<String, Object> body) {
        List<Object> items = dataOf(body);
        List<Transition> out = new ArrayList<>(items.size());
        for (Object item : items) {
            out.add(Transition.fromMap(objectOf(item)));
        }
        return Collections.unmodifiableList(out);
    }

    /**
     * Returns the configured operators.
     *
     * @param body the parsed answer, holding a {@code data} array
     * @return the configured operators
     */
    public static List<ConfiguredOperator> operators(Map<String, Object> body) {
        List<Object> items = dataOf(body);
        List<ConfiguredOperator> out = new ArrayList<>(items.size());
        for (Object item : items) {
            out.add(ConfiguredOperator.fromMap(objectOf(item)));
        }
        return Collections.unmodifiableList(out);
    }

    /**
     * Returns the simulator scenarios.
     *
     * @param body the parsed answer, holding a {@code data} array
     * @return the simulator scenarios
     */
    public static List<Scenario> scenarios(Map<String, Object> body) {
        List<Object> items = dataOf(body);
        List<Scenario> out = new ArrayList<>(items.size());
        for (Object item : items) {
            out.add(Scenario.fromMap(objectOf(item)));
        }
        return Collections.unmodifiableList(out);
    }

    /**
     * Returns the checkout view.
     *
     * @param body the parsed answer
     * @return the checkout view
     */
    public static Checkout checkout(Map<String, Object> body) {
        return Checkout.fromMap(Preconditions.requireNonNull(body, "body"));
    }

    private static List<Object> dataOf(Map<String, Object> body) {
        List<Object> items = Json.array(Preconditions.requireNonNull(body, "body"), "data");
        if (items == null) {
            throw new JsonException("the answer has no \"data\" array");
        }
        return items;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> objectOf(Object item) {
        if (!(item instanceof Map)) {
            throw new JsonException("an item of the list is not a JSON object");
        }
        return (Map<String, Object>) item;
    }

    private static Map<String, Object> parse(HttpResponse response) {
        byte[] body = response.body();
        if (body.length == 0) {
            return null;
        }
        String text = new String(body, StandardCharsets.UTF_8).trim();
        if (text.isEmpty()) {
            return null;
        }
        try {
            return Json.parseObject(text);
        } catch (JsonException notAnObject) {
            return null;
        }
    }

    private static Map<String, Object> errorOf(Map<String, Object> data) {
        Map<String, Object> error = Json.object(data, "error");
        return error == null ? Collections.emptyMap() : error;
    }
}
