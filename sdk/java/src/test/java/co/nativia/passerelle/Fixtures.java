package co.nativia.passerelle;

import co.nativia.passerelle.http.HttpResponse;
import co.nativia.passerelle.util.Json;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** The JSON shapes the API sends, shared by the tests. */
final class Fixtures {

    static final String PAYMENT_JSON = "{"
            + "\"id\":\"pay_1\","
            + "\"object\":\"payment\","
            + "\"account_id\":\"acct_default\","
            + "\"amount\":15000,"
            + "\"currency\":\"XAF\","
            + "\"operator\":\"mtn_momo\","
            + "\"phone\":\"+237670000000\","
            + "\"status\":\"pending\","
            + "\"failure_code\":null,"
            + "\"failure_message\":null,"
            + "\"reference\":\"CMD-1042\","
            + "\"description\":null,"
            + "\"metadata\":{\"cart\":\"7é\"},"
            + "\"operator_reference\":null,"
            + "\"payment_id\":null,"
            + "\"amount_refunded\":0,"
            + "\"next_action\":null,"
            + "\"livemode\":false,"
            + "\"created_at\":\"2026-12-16T09:00:00.000Z\","
            + "\"updated_at\":\"2026-12-16T09:00:00.000Z\","
            + "\"expires_at\":\"2026-12-16T09:05:00.000Z\""
            + "}";

    static final String TRANSITION_JSON = "{"
            + "\"id\":\"tr_1\","
            + "\"object\":\"transition\","
            + "\"transaction_id\":\"pay_1\","
            + "\"account_id\":\"acct_default\","
            + "\"from\":null,"
            + "\"to\":\"pending\","
            + "\"source\":\"api\","
            + "\"failure_code\":null,"
            + "\"created_at\":\"2026-12-16T09:00:00.000Z\""
            + "}";

    static final String CHECKOUT_JSON = "{"
            + "\"id\":\"pay_1\","
            + "\"object\":\"checkout\","
            + "\"amount\":15000,"
            + "\"currency\":\"XAF\","
            + "\"operator\":\"mtn_momo\","
            + "\"phone\":\"+237 6******00\","
            + "\"reference\":\"CMD-1042\","
            + "\"description\":null,"
            + "\"status\":\"pending\","
            + "\"failure_code\":null,"
            + "\"next_action\":null,"
            + "\"livemode\":false,"
            + "\"expires_at\":\"2026-12-16T09:05:00.000Z\""
            + "}";

    static final String OPERATOR_JSON = "{"
            + "\"operator\":\"mtn_momo\","
            + "\"name\":\"MTN Mobile Money\","
            + "\"livemode\":false,"
            + "\"currencies\":[\"XAF\",\"XOF\"],"
            + "\"payouts\":true,"
            + "\"refunds\":false"
            + "}";

    static final String SCENARIO_JSON = "{"
            + "\"suffix\":\"0001\","
            + "\"name\":\"insufficient_funds\","
            + "\"description\":\"The wallet does not hold enough.\""
            + "}";

    private Fixtures() {
    }

    /** @return a mutable payment object, fresh for each test */
    static Map<String, Object> payment() {
        return Json.parseObject(PAYMENT_JSON);
    }

    /** @return a mutable transition object, fresh for each test */
    static Map<String, Object> transition() {
        return Json.parseObject(TRANSITION_JSON);
    }

    /** @return a mutable checkout object, fresh for each test */
    static Map<String, Object> checkout() {
        return Json.parseObject(CHECKOUT_JSON);
    }

    /** @return a mutable configured-operator object, fresh for each test */
    static Map<String, Object> operator() {
        return Json.parseObject(OPERATOR_JSON);
    }

    /** @return a mutable scenario object, fresh for each test */
    static Map<String, Object> scenario() {
        return Json.parseObject(SCENARIO_JSON);
    }

    /** @return a mutable event object holding a succeeded payment, fresh for each test */
    static Map<String, Object> event() {
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("id", "evt_1");
        event.put("object", "event");
        event.put("type", "payment.succeeded");
        event.put("created_at", "2026-12-16T09:05:00.000Z");
        Map<String, Object> data = payment();
        data.put("status", "succeeded");
        event.put("data", data);
        return event;
    }

    /** @return the event as JSON, the way a webhook body carries it */
    static String eventJson() {
        return Json.write(event());
    }

    /** @return a copy of {@code base} with the given key/value pairs set, in order */
    static Map<String, Object> with(Map<String, Object> base, Object... pairs) {
        Map<String, Object> copy = new LinkedHashMap<>(base);
        for (int i = 0; i < pairs.length; i += 2) {
            copy.put((String) pairs[i], pairs[i + 1]);
        }
        return copy;
    }

    /** @return a list envelope: {@code {"object":"list","data":[...]}} */
    @SafeVarargs
    static Map<String, Object> list(Map<String, Object>... items) {
        Map<String, Object> list = new LinkedHashMap<>();
        list.put("object", "list");
        list.put("data", new ArrayList<Object>(Arrays.asList(items)));
        return list;
    }

    /** @return a list envelope holding the given raw items */
    static Map<String, Object> listOf(Object... items) {
        Map<String, Object> list = new LinkedHashMap<>();
        list.put("object", "list");
        list.put("data", new ArrayList<Object>(Arrays.asList(items)));
        return list;
    }

    /** @return an error body the way the API writes it */
    static Map<String, Object> error(String type, String message, String param) {
        Map<String, Object> error = new LinkedHashMap<>();
        error.put("type", type);
        error.put("message", message);
        if (param != null) {
            error.put("param", param);
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("error", error);
        return body;
    }

    // ----------------------------------------------------------------------------- HTTP answers

    /** @return a JSON answer with the given status */
    static HttpResponse json(int status, Map<String, Object> body) {
        return json(status, Json.write(body));
    }

    /** @return a JSON answer with the given status and body text */
    static HttpResponse json(int status, String body) {
        Map<String, List<String>> headers = new LinkedHashMap<>();
        headers.put("content-type", List.of("application/json; charset=utf-8"));
        return new HttpResponse(status, headers, body.getBytes(StandardCharsets.UTF_8));
    }

    /** @return a successful payment answer */
    static HttpResponse paymentAnswer() {
        return json(201, payment());
    }

    /** @return the error answer for a refused call */
    static HttpResponse errorAnswer(int status, String type, String message, String param) {
        return json(status, error(type, message, param));
    }
}
