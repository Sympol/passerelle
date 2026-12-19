package co.nativia.passerelle.model;

import co.nativia.passerelle.util.Json;
import co.nativia.passerelle.util.Preconditions;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * What the simulator does for a number ending with these digits, like a test card number.
 *
 * <p>Development only. Immutable.
 */
public final class Scenario {

    private final String suffix;
    private final String name;
    private final String description;
    private final Map<String, Object> raw;

    private Scenario(String suffix, String name, String description, Map<String, Object> raw) {
        this.suffix = suffix;
        this.name = name;
        this.description = description;
        this.raw = Collections.unmodifiableMap(new LinkedHashMap<>(raw));
    }

    /**
     * Returns the scenario.
     *
     * @param data the JSON object the API sent
     * @return the scenario
     * @throws co.nativia.passerelle.util.JsonException when a field the API always sends is missing
     */
    public static Scenario fromMap(Map<String, Object> data) {
        Preconditions.requireNonNull(data, "data");
        return new Scenario(
                Json.requireString(data, "suffix"),
                Json.requireString(data, "name"),
                Json.requireString(data, "description"),
                data);
    }

    /**
     * Returns the last four digits that pick this scenario, e.g. {@code 0001}.
     *
     * @return the last four digits that pick this scenario, e.g. {@code 0001}
     */
    public String suffix() {
        return suffix;
    }

    /**
     * Returns the scenario name, e.g. {@code insufficient_funds}.
     *
     * @return the scenario name, e.g. {@code insufficient_funds}
     */
    public String name() {
        return name;
    }

    /**
     * Returns what the simulator will do.
     *
     * @return what the simulator will do
     */
    public String description() {
        return description;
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
        return other instanceof Scenario && raw.equals(((Scenario) other).raw);
    }

    @Override
    public int hashCode() {
        return raw.hashCode();
    }

    @Override
    public String toString() {
        return "Scenario" + raw;
    }
}
