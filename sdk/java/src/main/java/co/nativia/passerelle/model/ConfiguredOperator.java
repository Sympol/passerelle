package co.nativia.passerelle.model;

import co.nativia.passerelle.util.Json;
import co.nativia.passerelle.util.JsonException;
import co.nativia.passerelle.util.Preconditions;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * An operator this Passerelle server can reach, with what it is set up to do.
 *
 * <p>Immutable.
 */
public final class ConfiguredOperator {

    private final EnumValue<Operator> operator;
    private final String name;
    private final boolean livemode;
    private final List<String> currencies;
    private final boolean payouts;
    private final boolean refunds;
    private final Map<String, Object> raw;

    private ConfiguredOperator(
            EnumValue<Operator> operator,
            String name,
            boolean livemode,
            List<String> currencies,
            boolean payouts,
            boolean refunds,
            Map<String, Object> raw) {
        this.operator = operator;
        this.name = name;
        this.livemode = livemode;
        this.currencies = currencies;
        this.payouts = payouts;
        this.refunds = refunds;
        this.raw = Collections.unmodifiableMap(new LinkedHashMap<>(raw));
    }

    /**
     * Returns the configured operator.
     *
     * @param data the JSON object the API sent
     * @return the configured operator
     * @throws JsonException when a field the API always sends is missing
     */
    public static ConfiguredOperator fromMap(Map<String, Object> data) {
        Preconditions.requireNonNull(data, "data");
        return new ConfiguredOperator(
                EnumValue.parse(Operator.class, Json.requireString(data, "operator")),
                Json.requireString(data, "name"),
                Json.bool(data, "livemode"),
                texts(data, "currencies"),
                Json.bool(data, "payouts"),
                Json.bool(data, "refunds"),
                data);
    }

    private static List<String> texts(Map<String, Object> data, String key) {
        List<Object> values = Json.array(data, key);
        if (values == null || values.isEmpty()) {
            return Collections.emptyList();
        }
        List<String> out = new ArrayList<>(values.size());
        for (Object value : values) {
            out.add(String.valueOf(value));
        }
        return Collections.unmodifiableList(out);
    }

    /**
     * Returns the operator.
     *
     * @return the operator
     */
    public EnumValue<Operator> operator() {
        return operator;
    }

    /**
     * Returns the operator's name, as a customer would read it.
     *
     * @return the operator's name, as a customer would read it
     */
    public String name() {
        return name;
    }

    /**
     * Returns whether this server reaches the operator for real.
     *
     * @return whether this server reaches the operator for real
     */
    public boolean livemode() {
        return livemode;
    }

    /**
     * Returns the currencies this server can use with the operator, e.g. {@code [XAF]}.
     *
     * @return the currencies this server can use with the operator, e.g. {@code [XAF]}
     */
    public List<String> currencies() {
        return currencies;
    }

    /**
     * Returns whether payouts are set up.
     *
     * @return whether payouts are set up
     */
    public boolean payouts() {
        return payouts;
    }

    /**
     * Returns whether refunds are set up.
     *
     * @return whether refunds are set up
     */
    public boolean refunds() {
        return refunds;
    }

    /**
     * Returns the JSON Passerelle sent, to pass on to your app.
     *
     * @return the JSON Passerelle sent, to pass on to your app
     */
    public Map<String, Object> raw() {
        return raw;
    }

    @Override
    public boolean equals(Object other) {
        return other instanceof ConfiguredOperator && raw.equals(((ConfiguredOperator) other).raw);
    }

    @Override
    public int hashCode() {
        return raw.hashCode();
    }

    @Override
    public String toString() {
        return "ConfiguredOperator" + raw;
    }
}
