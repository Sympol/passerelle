package co.nativia.passerelle.model;

import co.nativia.passerelle.util.Dates;
import co.nativia.passerelle.util.Json;
import co.nativia.passerelle.util.JsonException;
import co.nativia.passerelle.util.Preconditions;

import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * What a webhook carries: one transaction, and where it got to.
 *
 * <p>Immutable. The same event can arrive more than once: handle each {@link #id()} once.
 */
public final class Event {

    private final String id;
    private final EnumValue<EventType> type;
    private final Instant createdAt;
    private final Transaction data;
    private final Map<String, Object> raw;

    private Event(String id, EnumValue<EventType> type, Instant createdAt, Transaction data, Map<String, Object> raw) {
        this.id = id;
        this.type = type;
        this.createdAt = createdAt;
        this.data = data;
        this.raw = Collections.unmodifiableMap(new LinkedHashMap<>(raw));
    }

    /**
     * Returns the event.
     *
     * @param data the JSON object the API sent
     * @return the event
     * @throws JsonException when a field the API always sends is missing
     */
    public static Event fromMap(Map<String, Object> data) {
        Preconditions.requireNonNull(data, "data");
        Map<String, Object> transaction = Json.object(data, "data");
        if (transaction == null) {
            throw new JsonException("the event has no data");
        }
        return new Event(
                Json.requireString(data, "id"),
                EnumValue.parse(EventType.class, Json.requireString(data, "type")),
                Dates.parse(Json.requireString(data, "created_at")),
                Transaction.fromMap(transaction),
                data);
    }

    /**
     * Returns the event id. Same id on redelivery: deduplicate on it.
     *
     * @return the event id. Same id on redelivery: deduplicate on it.
     */
    public String id() {
        return id;
    }

    /**
     * Returns what happened. {@link EventType#isFinal()} says whether another event will follow.
     *
     * @return what happened. {@link EventType#isFinal()} says whether another event will follow.
     */
    public EnumValue<EventType> type() {
        return type;
    }

    /**
     * Returns when the event was created.
     *
     * @return when the event was created
     */
    public Instant createdAt() {
        return createdAt;
    }

    /**
     * Returns the transaction it is about.
     *
     * @return the transaction it is about
     */
    public Transaction data() {
        return data;
    }

    /**
     * Returns the JSON Passerelle sent, to pass on to your app. Holds any field newer than this version of
     * the client.
     *
     * @return the JSON Passerelle sent, to pass on to your app. Holds any field newer than this
     *         version of the client.
     */
    public Map<String, Object> raw() {
        return raw;
    }

    @Override
    public boolean equals(Object other) {
        return other instanceof Event && raw.equals(((Event) other).raw);
    }

    @Override
    public int hashCode() {
        return raw.hashCode();
    }

    @Override
    public String toString() {
        return "Event" + raw;
    }
}
