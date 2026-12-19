package co.nativia.passerelle;

import co.nativia.passerelle.config.PasserelleConfig;
import co.nativia.passerelle.error.ApiException;
import co.nativia.passerelle.error.ErrorCategory;
import co.nativia.passerelle.error.ErrorType;
import co.nativia.passerelle.model.Checkout;
import co.nativia.passerelle.model.ConfiguredOperator;
import co.nativia.passerelle.model.FailureCode;
import co.nativia.passerelle.model.Operator;
import co.nativia.passerelle.model.Scenario;
import co.nativia.passerelle.model.Status;
import co.nativia.passerelle.model.Transaction;
import co.nativia.passerelle.model.TransactionKind;
import co.nativia.passerelle.model.Transition;
import co.nativia.passerelle.request.RefundRequest;
import co.nativia.passerelle.request.TransactionRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

/**
 * The client against a real Passerelle simulator: start one with
 * {@code npx @nativia/passerelle dev --delay 200} (or {@code node packages/passerelle/dist/cli.js dev
 * --delay 200} in this repository) and set {@code PASSERELLE_URL=http://localhost:8787}.
 *
 * <p>The tests are skipped when {@code PASSERELLE_URL} is not set. {@code PASSERELLE_API_KEY}
 * defaults to the development key of the simulator, {@code sk_test_passerelle}.
 */
@EnabledIfEnvironmentVariable(named = "PASSERELLE_URL", matches = ".+")
class PasserelleSimulatorIT {

    private Passerelle client;

    @BeforeEach
    void makeClient() {
        String url = System.getenv("PASSERELLE_URL");
        String key = System.getenv().getOrDefault("PASSERELLE_API_KEY", "sk_test_passerelle");
        client = new Passerelle(PasserelleConfig.builder(url, key)
                .requestTimeout(Duration.ofSeconds(30))
                .build());
    }

    @Test
    void paysThenRefundsAgainstTheSimulator() throws Exception {
        String reference = "JAVA-IT-" + System.nanoTime();
        TransactionRequest order = TransactionRequest.builder(15000, "XAF", "+237670000000")
                .operator(Operator.MTN_MOMO)
                .reference(reference)
                .metadata(Map.of("cart", "7é"))
                .idempotencyKey(reference + "-1")
                .build();

        Transaction payment = client.createPayment(order);

        assertNotNull(payment.id());
        assertFalse(payment.id().isEmpty());
        assertEquals(TransactionKind.PAYMENT, payment.kind().known().get());
        assertEquals(Operator.MTN_MOMO, payment.operator().known().get());
        assertEquals(15000, payment.amount());
        assertEquals("XAF", payment.currency());
        assertEquals(reference, payment.reference().get());
        assertEquals(Map.of("cart", "7é"), payment.metadata());
        assertEquals(payment.id(), client.createPayment(order).id(),
                "The same key and arguments give back the same payment");

        Transaction settled = settled(payment);
        assertEquals(Status.SUCCEEDED, settled.status().known().get());
        assertEquals(Status.SUCCEEDED, client.refreshPayment(payment.id()).status().known().get());

        List<Transition> history = client.listPaymentTransitions(payment.id());
        assertFalse(history.isEmpty(), "every payment has a history");
        assertEquals(payment.id(), history.get(0).transactionId());
        assertTrue(history.stream().anyMatch(transition -> transition.to().is(Status.PENDING)),
                "the first status was pending");
        assertNotNull(client.getPayment(payment.id()).updatedAt());

        List<Transaction> payments = client.listPayments(100);
        assertTrue(payments.stream().map(Transaction::id).collect(Collectors.toList()).contains(payment.id()));

        Checkout checkout = client.getCheckout(payment.id());
        assertEquals(payment.id(), checkout.id());
        assertEquals(15000, checkout.amount());
        assertFalse(checkout.phone().contains("670000000"), "the checkout view masks the phone number: " + checkout.phone());

        Transaction refund = settled(client.createRefund(payment.id(), RefundRequest.builder()
                .amount(5000)
                .reason("Article returned")
                .metadata(Map.of("ticket", "12"))
                .idempotencyKey(reference + "-refund-1")
                .build()));
        assertEquals(TransactionKind.REFUND, refund.kind().known().get());
        assertEquals(Status.SUCCEEDED, refund.status().known().get());
        assertEquals(5000, refund.amount());
        assertEquals(payment.id(), refund.paymentId().get());
        assertEquals(5000, client.getPayment(payment.id()).amountRefunded());

        assertTrue(client.listPaymentRefunds(payment.id()).stream().anyMatch(r -> r.id().equals(refund.id())));
        assertTrue(client.listRefunds(100).stream().anyMatch(r -> r.id().equals(refund.id())));
        assertEquals(refund.id(), client.getRefund(refund.id()).id());
        assertEquals(refund.id(), client.refreshRefund(refund.id()).id());
        assertFalse(client.listRefundTransitions(refund.id()).isEmpty());

        Transaction rest = settled(client.createRefund(payment.id(), RefundRequest.builder()
                .idempotencyKey(reference + "-refund-2")
                .build()));
        assertEquals(10000, rest.amount(), "without an amount, what is left is refunded");
        assertEquals(15000, client.getPayment(payment.id()).amountRefunded());
    }

    @Test
    void sendsAPayoutAndUsesTheSimulatorControls() throws Exception {
        String reference = "JAVA-IT-PAYOUT-" + System.nanoTime();

        Transaction payout = settled(client.createPayout(TransactionRequest.builder(2000, "XAF", "+237670000000")
                .reference(reference)
                .idempotencyKey(reference)
                .build()));
        assertEquals(TransactionKind.PAYOUT, payout.kind().known().get());
        assertEquals(Status.SUCCEEDED, payout.status().known().get());
        assertEquals(2000, payout.amount());
        assertTrue(client.listPayouts(100).stream().anyMatch(t -> t.id().equals(payout.id())));
        assertEquals(payout.id(), client.refreshPayout(payout.id()).id());
        assertFalse(client.listPayoutTransitions(payout.id()).isEmpty());

        Transaction withPage = client.createPayment(TransactionRequest.builder(500, "XOF", "+221770000009")
                .operator(Operator.WAVE)
                .idempotencyKey(reference + "-wave")
                .build());
        assertTrue(withPage.nextAction().isPresent(), "Wave sends a page to open");
        assertTrue(withPage.nextAction().get().url().endsWith("/checkout/" + withPage.id()));
        assertEquals(Status.SUCCEEDED, client.approveSimulated(withPage.id()).status().known().get());

        Transaction toDecline = client.createPayment(TransactionRequest.builder(500, "XAF", "+237670000009")
                .idempotencyKey(reference + "-decline")
                .build());
        assertEquals(Status.FAILED, client.declineSimulated(toDecline.id()).status().known().get());
    }

    @Test
    void reportsTheErrorsAndTheFailureCodesOfTheSimulator() throws Exception {
        ApiException unknown = assertThrows(ApiException.class, () -> client.getPayment("pay_unknown"));
        assertEquals(404, unknown.status());
        assertEquals(ErrorType.NOT_FOUND, unknown.type().get());
        assertEquals(ErrorCategory.NOT_FOUND, unknown.category());

        ApiException wrongKey = assertThrows(ApiException.class,
                () -> new Passerelle(System.getenv("PASSERELLE_URL"), "wrong").listPayments());
        assertEquals(401, wrongKey.status());
        assertEquals(ErrorType.AUTHENTICATION_ERROR, wrongKey.type().get());
        assertEquals(ErrorCategory.AUTHENTICATION, wrongKey.category());

        ApiException invalid = assertThrows(ApiException.class, () -> client.createPayment(
                TransactionRequest.builder(500, "XAF", "not-a-phone").idempotencyKey("java-it-bad-" + System.nanoTime()).build()));
        assertEquals(400, invalid.status());
        assertEquals(ErrorType.INVALID_REQUEST, invalid.type().get());
        assertEquals(ErrorCategory.VALIDATION, invalid.category());
        assertEquals("phone", invalid.param().get());

        ApiException operatorDown = assertThrows(ApiException.class, () -> client.createPayment(
                TransactionRequest.builder(500, "XAF", "+237670000011").idempotencyKey("java-it-down-" + System.nanoTime()).build()));
        assertEquals(502, operatorDown.status());
        assertEquals(ErrorType.OPERATOR_ERROR, operatorDown.type().get());
        assertEquals(ErrorCategory.OPERATOR, operatorDown.category());
        assertTrue(operatorDown.retryable());

        String conflictKey = "java-it-conflict-" + System.nanoTime();
        client.createPayment(TransactionRequest.builder(500, "XAF", "+237670000000").idempotencyKey(conflictKey).build());
        ApiException conflict = assertThrows(ApiException.class, () -> client.createPayment(
                TransactionRequest.builder(600, "XAF", "+237670000000").idempotencyKey(conflictKey).build()));
        assertEquals(409, conflict.status());
        assertEquals(ErrorType.IDEMPOTENCY_CONFLICT, conflict.type().get());
        assertEquals(ErrorCategory.CONFLICT, conflict.category());
        assertFalse(conflict.retryable());

        Transaction refused = settled(client.createPayment(TransactionRequest.builder(500, "XAF", "+237670000001")
                .idempotencyKey("java-it-insufficient-" + System.nanoTime())
                .build()));
        assertEquals(Status.FAILED, refused.status().known().get());
        assertEquals(FailureCode.INSUFFICIENT_FUNDS, refused.failureCode().get().known().get());

        client.health();
        List<ConfiguredOperator> operators = client.listOperators();
        assertTrue(operators.stream().anyMatch(o -> o.operator().is(Operator.MTN_MOMO)));
        List<Scenario> scenarios = client.listScenarios();
        assertTrue(scenarios.stream().anyMatch(s -> s.name().equals("insufficient_funds")));
    }

    /**
     * Polls the simulator until a transaction reaches a final status, the way an application
     * waits for the final webhook but by reading the resource.
     */
    private Transaction settled(Transaction transaction) throws Exception {
        Transaction current = transaction;
        for (int attempt = 0; attempt < 150; attempt++) {
            Status status = current.status().known().orElse(null);
            if (status != null && !status.isOpen()) {
                return current;
            }
            Thread.sleep(100);
            if ("payment".equals(current.kind().id())) {
                current = client.getPayment(current.id());
            } else if ("payout".equals(current.kind().id())) {
                current = client.getPayout(current.id());
            } else {
                current = client.getRefund(current.id());
            }
        }
        fail("the transaction did not settle in 15 seconds: " + transaction.id() + " " + current.status().id());
        return current;
    }
}
