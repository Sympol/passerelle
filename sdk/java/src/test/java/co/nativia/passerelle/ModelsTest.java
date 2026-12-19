package co.nativia.passerelle;

import co.nativia.passerelle.model.Checkout;
import co.nativia.passerelle.model.ConfiguredOperator;
import co.nativia.passerelle.model.EnumValue;
import co.nativia.passerelle.model.Event;
import co.nativia.passerelle.model.EventType;
import co.nativia.passerelle.model.FailureCode;
import co.nativia.passerelle.model.NextAction;
import co.nativia.passerelle.model.Operator;
import co.nativia.passerelle.model.Scenario;
import co.nativia.passerelle.model.Status;
import co.nativia.passerelle.model.Transaction;
import co.nativia.passerelle.model.TransactionKind;
import co.nativia.passerelle.model.Transition;
import co.nativia.passerelle.model.TransitionSource;
import co.nativia.passerelle.util.Json;
import co.nativia.passerelle.util.JsonException;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ModelsTest {

    private static final Instant CREATED = Instant.parse("2026-12-16T09:00:00Z");
    private static final Instant EXPIRES = Instant.parse("2026-12-16T09:05:00Z");

    @Test
    void readsAPaymentWithEverythingItAlwaysCarries() {
        Map<String, Object> raw = Fixtures.payment();
        Transaction transaction = Transaction.fromMap(raw);

        assertEquals("pay_1", transaction.id());
        assertEquals(TransactionKind.PAYMENT, transaction.kind().known().get());
        assertEquals("payment", transaction.kind().id());
        assertEquals("acct_default", transaction.accountId());
        assertEquals(15000, transaction.amount());
        assertEquals("XAF", transaction.currency());
        assertEquals(Operator.MTN_MOMO, transaction.operator().known().get());
        assertEquals("+237670000000", transaction.phone());
        assertEquals(Status.PENDING, transaction.status().known().get());
        assertEquals(Optional.empty(), transaction.failureCode());
        assertEquals(Optional.empty(), transaction.failureMessage());
        assertEquals(Optional.of("CMD-1042"), transaction.reference());
        assertEquals(Optional.empty(), transaction.description());
        assertEquals(Map.of("cart", "7é"), transaction.metadata());
        assertEquals(Optional.empty(), transaction.operatorReference());
        assertEquals(Optional.empty(), transaction.paymentId());
        assertEquals(0, transaction.amountRefunded());
        assertEquals(Optional.empty(), transaction.nextAction());
        assertFalse(transaction.livemode());
        assertEquals(CREATED, transaction.createdAt());
        assertEquals(CREATED, transaction.updatedAt());
        assertEquals(EXPIRES, transaction.expiresAt());
        assertEquals(raw, transaction.raw());

        raw.put("after", 1);
        assertFalse(transaction.raw().containsKey("after"), "the raw copy is independent of the caller's map");
        assertThrows(UnsupportedOperationException.class, () -> transaction.raw().put("x", 1));
        assertThrows(UnsupportedOperationException.class, () -> transaction.metadata().put("x", "y"));
    }

    @Test
    void readsTheOptionalFieldsOfAPaymentWhenTheApiSendsThem() {
        Map<String, Object> action = new LinkedHashMap<>();
        action.put("type", "redirect");
        action.put("url", "https://pay.example/checkout/pay_1");
        Map<String, Object> raw = Fixtures.with(Fixtures.payment(),
                "status", "succeeded",
                "failure_code", "insufficient_funds",
                "failure_message", "The wallet is empty",
                "description", "Order 1042",
                "operator_reference", "op_9988",
                "payment_id", "pay_parent",
                "amount_refunded", 5000,
                "livemode", true,
                "next_action", action);
        Transaction transaction = Transaction.fromMap(raw);

        assertEquals(Status.SUCCEEDED, transaction.status().known().get());
        assertEquals(FailureCode.INSUFFICIENT_FUNDS, transaction.failureCode().get().known().get());
        assertEquals(Optional.of("The wallet is empty"), transaction.failureMessage());
        assertEquals(Optional.of("Order 1042"), transaction.description());
        assertEquals(Optional.of("op_9988"), transaction.operatorReference());
        assertEquals(Optional.of("pay_parent"), transaction.paymentId());
        assertEquals(5000, transaction.amountRefunded());
        assertTrue(transaction.livemode());

        NextAction nextAction = transaction.nextAction().get();
        assertEquals("redirect", nextAction.type());
        assertEquals("https://pay.example/checkout/pay_1", nextAction.url());
        assertEquals(action, nextAction.raw());
        assertEquals(NextAction.fromMap(action), nextAction);
        assertEquals(NextAction.fromMap(action).hashCode(), nextAction.hashCode());
        assertEquals(nextAction, nextAction);
        assertNotEquals(nextAction, null);
        assertNotEquals(nextAction, "redirect");
        assertNotEquals(nextAction, NextAction.fromMap(Fixtures.with(action, "url", "https://other.example")));
        assertTrue(nextAction.toString().contains("NextAction"));
    }

    @Test
    void keepsValuesThisVersionOfTheClientDoesNotKnow() {
        Map<String, Object> raw = Fixtures.with(Fixtures.payment(),
                "object", "a_new_kind",
                "operator", "new_money",
                "status", "new_status",
                "failure_code", "new_code",
                "new_field", Map.of("nested", true));
        Transaction transaction = Transaction.fromMap(raw);

        assertEquals("a_new_kind", transaction.kind().id());
        assertEquals(Optional.empty(), transaction.kind().known());
        assertEquals("new_money", transaction.operator().id());
        assertEquals(Optional.empty(), transaction.operator().known());
        assertEquals("new_status", transaction.status().id());
        assertEquals(Optional.empty(), transaction.status().known());
        assertEquals("new_code", transaction.failureCode().get().id());
        assertEquals(Optional.empty(), transaction.failureCode().get().known());
        assertEquals(Map.of("nested", true), transaction.raw().get("new_field"));
    }

    @Test
    void refusesATransactionWithoutAFieldTheApiAlwaysSends() {
        for (String field : List.of(
                "id", "object", "account_id", "amount", "currency", "operator", "phone",
                "status", "created_at", "updated_at", "expires_at")) {
            Map<String, Object> raw = Fixtures.payment();
            raw.remove(field);
            assertThrows(JsonException.class, () -> Transaction.fromMap(raw), "missing " + field);
        }
        assertThrows(JsonException.class, () -> Transaction.fromMap(Json.parseObject("{\"id\":\"x\"}")));
        assertThrows(JsonException.class, () -> Transaction.fromMap(Fixtures.with(Fixtures.payment(), "amount", "many")));
        assertThrows(java.time.format.DateTimeParseException.class, () -> Transaction.fromMap(Fixtures.with(Fixtures.payment(), "created_at", "yesterday")));
        assertThrows(IllegalArgumentException.class, () -> Transaction.fromMap(null));
    }

    @Test
    void aTransactionIsAValue() {
        Transaction transaction = Transaction.fromMap(Fixtures.payment());
        Transaction same = Transaction.fromMap(Fixtures.payment());

        assertEquals(transaction, transaction);
        assertEquals(transaction, same);
        assertEquals(transaction.hashCode(), same.hashCode());
        assertNotEquals(transaction, Transaction.fromMap(Fixtures.with(Fixtures.payment(), "amount", 1)));
        assertNotEquals(transaction, null);
        assertNotEquals(transaction, "pay_1");
        assertTrue(transaction.toString().contains("Transaction"));
        assertTrue(transaction.toString().contains("pay_1"));
    }

    @Test
    void readsACheckoutView() {
        Map<String, Object> raw = Fixtures.checkout();
        Checkout checkout = Checkout.fromMap(raw);

        assertEquals("pay_1", checkout.id());
        assertEquals(15000, checkout.amount());
        assertEquals("XAF", checkout.currency());
        assertEquals(Operator.MTN_MOMO, checkout.operator().known().get());
        assertEquals("+237 6******00", checkout.phone());
        assertEquals(Optional.of("CMD-1042"), checkout.reference());
        assertEquals(Optional.empty(), checkout.description());
        assertEquals(Status.PENDING, checkout.status().known().get());
        assertEquals(Optional.empty(), checkout.failureCode());
        assertEquals(Optional.empty(), checkout.nextAction());
        assertFalse(checkout.livemode());
        assertEquals(EXPIRES, checkout.expiresAt());
        assertEquals(raw, checkout.raw());
        assertThrows(UnsupportedOperationException.class, () -> checkout.raw().put("x", 1));

        Map<String, Object> action = Map.of("type", "redirect", "url", "https://pay.example/checkout/pay_1");
        Checkout full = Checkout.fromMap(Fixtures.with(raw,
                "status", "failed", "failure_code", "rejected_by_user", "next_action", action,
                "description", "Order", "livemode", true));
        assertEquals(FailureCode.REJECTED_BY_USER, full.failureCode().get().known().get());
        assertEquals("https://pay.example/checkout/pay_1", full.nextAction().get().url());
        assertEquals(Optional.of("Order"), full.description());
        assertTrue(full.livemode());
    }

    @Test
    void refusesACheckoutWithoutItsRequiredFields() {
        for (String field : List.of("id", "amount", "currency", "operator", "phone", "status", "expires_at")) {
            Map<String, Object> raw = Fixtures.checkout();
            raw.remove(field);
            assertThrows(JsonException.class, () -> Checkout.fromMap(raw), "missing " + field);
        }
        assertThrows(IllegalArgumentException.class, () -> Checkout.fromMap(null));
    }

    @Test
    void aCheckoutIsAValue() {
        Checkout checkout = Checkout.fromMap(Fixtures.checkout());
        Checkout same = Checkout.fromMap(Fixtures.checkout());

        assertEquals(checkout, checkout);
        assertEquals(checkout, same);
        assertEquals(checkout.hashCode(), same.hashCode());
        assertNotEquals(checkout, Checkout.fromMap(Fixtures.with(Fixtures.checkout(), "amount", 1)));
        assertNotEquals(checkout, null);
        assertNotEquals(checkout, "checkout");
        assertTrue(checkout.toString().contains("Checkout"));
    }

    @Test
    void readsAnEventAndTheTransactionItCarries() {
        Map<String, Object> raw = Fixtures.event();
        Event event = Event.fromMap(raw);

        assertEquals("evt_1", event.id());
        assertEquals(EventType.PAYMENT_SUCCEEDED, event.type().known().get());
        assertEquals("payment.succeeded", event.type().id());
        assertEquals(EXPIRES, event.createdAt());
        assertEquals("pay_1", event.data().id());
        assertEquals(Status.SUCCEEDED, event.data().status().known().get());
        assertEquals(raw, event.raw());
        assertThrows(UnsupportedOperationException.class, () -> event.raw().put("x", 1));
    }

    @Test
    void keepsAnEventTypeThisClientDoesNotKnow() {
        Map<String, Object> raw = Fixtures.with(Fixtures.event(), "type", "payment.something_new");
        Event event = Event.fromMap(raw);

        assertEquals("payment.something_new", event.type().id());
        assertEquals(Optional.empty(), event.type().known());
    }

    @Test
    void refusesAnEventWithoutItsDataOrItsId() {
        Map<String, Object> noData = Fixtures.event();
        noData.remove("data");
        assertThrows(JsonException.class, () -> Event.fromMap(noData));
        assertThrows(JsonException.class, () -> Event.fromMap(Fixtures.with(Fixtures.event(), "data", "text")));
        assertThrows(JsonException.class, () -> Event.fromMap(Fixtures.with(Fixtures.event(), "data", null)));

        Map<String, Object> noId = Fixtures.event();
        noId.remove("id");
        assertThrows(JsonException.class, () -> Event.fromMap(noId));
        Map<String, Object> noType = Fixtures.event();
        noType.remove("type");
        assertThrows(JsonException.class, () -> Event.fromMap(noType));
        Map<String, Object> noCreatedAt = Fixtures.event();
        noCreatedAt.remove("created_at");
        assertThrows(JsonException.class, () -> Event.fromMap(noCreatedAt));
        assertThrows(IllegalArgumentException.class, () -> Event.fromMap(null));
    }

    @Test
    void anEventIsAValue() {
        Event event = Event.fromMap(Fixtures.event());
        Event same = Event.fromMap(Fixtures.event());

        assertEquals(event, event);
        assertEquals(event, same);
        assertEquals(event.hashCode(), same.hashCode());
        assertNotEquals(event, Event.fromMap(Fixtures.with(Fixtures.event(), "id", "evt_2")));
        assertNotEquals(event, null);
        assertNotEquals(event, "evt_1");
        assertTrue(event.toString().contains("Event"));
        assertTrue(event.toString().contains("evt_1"));
    }

    @Test
    void readsAConfiguredOperator() {
        Map<String, Object> raw = Fixtures.operator();
        ConfiguredOperator operator = ConfiguredOperator.fromMap(raw);

        assertEquals(Operator.MTN_MOMO, operator.operator().known().get());
        assertEquals("MTN Mobile Money", operator.name());
        assertFalse(operator.livemode());
        assertEquals(List.of("XAF", "XOF"), operator.currencies());
        assertTrue(operator.payouts());
        assertFalse(operator.refunds());
        assertEquals(raw, operator.raw());
        assertThrows(UnsupportedOperationException.class, () -> operator.currencies().add("EUR"));
        assertThrows(UnsupportedOperationException.class, () -> operator.raw().put("x", 1));
    }

    @Test
    void aConfiguredOperatorWithoutCurrenciesHasAnEmptyList() {
        Map<String, Object> raw = Fixtures.operator();
        raw.remove("currencies");
        ConfiguredOperator none = ConfiguredOperator.fromMap(raw);
        assertTrue(none.currencies().isEmpty());

        assertEquals(none, ConfiguredOperator.fromMap(raw));
        assertEquals(none.hashCode(), ConfiguredOperator.fromMap(raw).hashCode());
        assertTrue(none.currencies().isEmpty());
        assertEquals("1", ConfiguredOperator.fromMap(Fixtures.with(Fixtures.operator(), "currencies", List.of(1, "XOF")))
                .currencies().get(0));
        assertThrows(JsonException.class, () -> ConfiguredOperator.fromMap(Json.parseObject("{\"name\":\"x\"}")));
        assertThrows(IllegalArgumentException.class, () -> ConfiguredOperator.fromMap(null));

        ConfiguredOperator operator = ConfiguredOperator.fromMap(Fixtures.operator());
        assertNotEquals(operator, none);
        assertNotEquals(operator, null);
        assertNotEquals(operator, "mtn_momo");
        assertTrue(operator.toString().contains("ConfiguredOperator"));
        assertTrue(operator.toString().contains("mtn_momo"));
    }

    @Test
    void readsATransitionWithAndWithoutAStatusItCameFrom() {
        Map<String, Object> raw = Fixtures.transition();
        Transition transition = Transition.fromMap(raw);

        assertEquals("tr_1", transition.id());
        assertEquals("pay_1", transition.transactionId());
        assertEquals("acct_default", transition.accountId());
        assertEquals(Optional.empty(), transition.from());
        assertEquals(Status.PENDING, transition.to().known().get());
        assertEquals(TransitionSource.API, transition.source().known().get());
        assertEquals(Optional.empty(), transition.failureCode());
        assertEquals(CREATED, transition.createdAt());
        assertEquals(raw, transition.raw());

        Transition moved = Transition.fromMap(Fixtures.with(raw,
                "from", "pending", "to", "failed", "source", "timer", "failure_code", "timeout"));
        assertEquals(Status.PENDING, moved.from().get().known().get());
        assertEquals(Status.FAILED, moved.to().known().get());
        assertEquals(TransitionSource.TIMER, moved.source().known().get());
        assertEquals(FailureCode.TIMEOUT, moved.failureCode().get().known().get());
    }

    @Test
    void aTransitionIsAValueAndNeedsItsRequiredFields() {
        Transition transition = Transition.fromMap(Fixtures.transition());
        Transition same = Transition.fromMap(Fixtures.transition());

        assertEquals(transition, transition);
        assertEquals(transition, same);
        assertEquals(transition.hashCode(), same.hashCode());
        assertNotEquals(transition, Transition.fromMap(Fixtures.with(Fixtures.transition(), "to", "succeeded")));
        assertNotEquals(transition, null);
        assertNotEquals(transition, "tr_1");
        assertTrue(transition.toString().contains("Transition"));
        assertThrows(UnsupportedOperationException.class, () -> transition.raw().put("x", 1));

        for (String field : List.of("id", "transaction_id", "account_id", "to", "source", "created_at")) {
            Map<String, Object> raw = Fixtures.transition();
            raw.remove(field);
            assertThrows(JsonException.class, () -> Transition.fromMap(raw), "missing " + field);
        }
        assertThrows(IllegalArgumentException.class, () -> Transition.fromMap(null));
    }

    @Test
    void readsASimulatorScenario() {
        Map<String, Object> raw = Fixtures.scenario();
        Scenario scenario = Scenario.fromMap(raw);

        assertEquals("0001", scenario.suffix());
        assertEquals("insufficient_funds", scenario.name());
        assertEquals("The wallet does not hold enough.", scenario.description());
        assertEquals(raw, scenario.raw());
        assertEquals(scenario, Scenario.fromMap(Fixtures.scenario()));
        assertEquals(scenario.hashCode(), Scenario.fromMap(Fixtures.scenario()).hashCode());
        assertNotEquals(scenario, Scenario.fromMap(Fixtures.with(Fixtures.scenario(), "suffix", "0000")));
        assertNotEquals(scenario, null);
        assertNotEquals(scenario, "0001");
        assertTrue(scenario.toString().contains("Scenario"));
        assertThrows(UnsupportedOperationException.class, () -> scenario.raw().put("x", 1));

        for (String field : List.of("suffix", "name", "description")) {
            Map<String, Object> missing = Fixtures.scenario();
            missing.remove(field);
            assertThrows(JsonException.class, () -> Scenario.fromMap(missing), "missing " + field);
        }
        assertThrows(IllegalArgumentException.class, () -> Scenario.fromMap(null));
    }

    @Test
    void aNextActionNeedsItsTypeAndItsUrl() {
        Map<String, Object> action = new LinkedHashMap<>();
        action.put("type", "redirect");
        action.put("url", "https://pay.example/checkout/pay_1");

        assertEquals("redirect", NextAction.fromMap(action).type());
        assertThrows(JsonException.class, () -> NextAction.fromMap(Json.parseObject("{\"type\":\"redirect\"}")));
        assertThrows(IllegalArgumentException.class, () -> NextAction.fromMap(null));
    }

    @Test
    void aKnownOrUnknownValueIsTheSameKindOfValue() {
        EnumValue<Operator> known = EnumValue.parse(Operator.class, "mtn_momo");
        assertEquals(Optional.of(Operator.MTN_MOMO), known.known());
        assertTrue(known.is(Operator.MTN_MOMO));
        assertFalse(known.is(Operator.WAVE));
        assertFalse(known.is(null));
        assertEquals("mtn_momo", known.id());
        assertEquals("mtn_momo", known.toString());
        assertEquals(EnumValue.of(Operator.MTN_MOMO), known);
        assertEquals(EnumValue.of(Operator.MTN_MOMO).hashCode(), known.hashCode());
        assertNotEquals(EnumValue.of(Operator.WAVE), known);

        EnumValue<Operator> unknown = EnumValue.parse(Operator.class, "new_money");
        assertEquals(Optional.empty(), unknown.known());
        assertFalse(unknown.is(Operator.MTN_MOMO));
        assertEquals("new_money", unknown.id());
        assertEquals(unknown, unknown);
        assertEquals(unknown, EnumValue.ofText("new_money"));
        assertEquals(unknown.hashCode(), EnumValue.ofText("new_money").hashCode());
        assertNotEquals(unknown, EnumValue.ofText("another_money"));
        assertNotEquals(unknown, known);
        assertNotEquals(unknown, null);
        assertNotEquals(unknown, "new_money");
        assertEquals("new_money", unknown.toString());

        assertNull(EnumValue.parseOrNull(Operator.class, null));
        assertEquals(known, EnumValue.parseOrNull(Operator.class, "mtn_momo"));
    }

    @Test
    void refusesAnEmptyValue() {
        assertThrows(IllegalArgumentException.class, () -> EnumValue.of(null));
        assertThrows(IllegalArgumentException.class, () -> EnumValue.ofText(null));
        assertThrows(IllegalArgumentException.class, () -> EnumValue.ofText(" "));
        assertThrows(IllegalArgumentException.class, () -> EnumValue.parse(null, "mtn_momo"));
        assertThrows(IllegalArgumentException.class, () -> EnumValue.parse(Operator.class, null));
        assertThrows(IllegalArgumentException.class, () -> EnumValue.parse(Operator.class, " "));
    }

    @Test
    void everyValueTheClientKnowsHasTheTextTheApiUses() {
        for (Operator operator : Operator.values()) {
            assertNotNull(operator.id());
        }
        for (Status status : Status.values()) {
            assertNotNull(status.id());
            assertEquals(status == Status.PENDING || status == Status.UNCONFIRMED, status.isOpen(), status.id());
        }
        for (TransactionKind kind : TransactionKind.values()) {
            assertNotNull(kind.id());
        }
        for (TransitionSource source : TransitionSource.values()) {
            assertNotNull(source.id());
        }
        for (FailureCode code : FailureCode.values()) {
            assertNotNull(code.id());
        }
        for (EventType type : EventType.values()) {
            assertNotNull(type.id());
            assertEquals(!type.id().endsWith(".unconfirmed"), type.isFinal(), type.id());
        }

        assertTrue(Status.PENDING.isOpen());
        assertTrue(Status.UNCONFIRMED.isOpen());
        assertFalse(Status.SUCCEEDED.isOpen());
        assertFalse(Status.FAILED.isOpen());
        assertFalse(Status.EXPIRED.isOpen());
        assertTrue(EventType.PAYMENT_SUCCEEDED.isFinal());
        assertFalse(EventType.PAYMENT_UNCONFIRMED.isFinal());
        assertEquals("payout", TransactionKind.PAYOUT.id());
        assertEquals("refund", TransactionKind.REFUND.id());
        assertEquals("reconciliation", TransitionSource.RECONCILIATION.id());
        assertEquals("insufficient_funds", FailureCode.INSUFFICIENT_FUNDS.id());
        assertEquals("payment.succeeded", EventType.PAYMENT_SUCCEEDED.id());
        assertEquals("pending", Status.PENDING.id());
    }

    @Test
    void namesTheOperatorsTheWayTheApiDoes() {
        List<String> ids = new ArrayList<>();
        for (Operator operator : Operator.values()) {
            ids.add(operator.id());
        }
        assertEquals(List.of("mtn_momo", "orange_money", "wave", "mpesa", "airtel_money", "moov_money"), ids);
    }
}
