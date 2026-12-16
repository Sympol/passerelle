"""Every call, against a real server: `passerelle dev --delay 200`, with its address in PASSERELLE_URL."""

import os
import time
import unittest
from secrets import token_hex

from nativia_passerelle import (
    ApiError,
    ErrorType,
    FailureCode,
    Operator,
    Passerelle,
    Status,
    TransactionKind,
)

URL = os.environ.get("PASSERELLE_URL", "")


@unittest.skipUnless(URL, "Set PASSERELLE_URL to test against the simulator")
class SimulatorTest(unittest.TestCase):
    def setUp(self):
        self.p = Passerelle(URL, os.environ.get("PASSERELLE_API_KEY", "sk_test_passerelle"))

    def settled(self, tx):
        read = {"payment": self.p.get_payment, "payout": self.p.get_payout, "refund": self.p.get_refund}[tx.object]
        for _ in range(100):
            if tx.status != Status.PENDING:
                break
            time.sleep(0.1)
            tx = read(tx.id)
        return tx

    def pay(self, phone, **more):
        return self.p.create_payment(amount=500, currency="XAF", phone=phone, **more)

    def test_a_payment_from_start_to_refund(self):
        p = self.p
        order = {"amount": 15000, "currency": "XAF", "phone": "+237670000000", "reference": "CMD-1042", "metadata": {"cart": "7é"}, "idempotency_key": token_hex(8)}
        payment = p.create_payment(**order)
        self.assertEqual((Status.PENDING, Operator.MTN_MOMO, {"cart": "7é"}), (payment.status, payment.operator, payment.metadata))
        self.assertEqual(payment.id, p.create_payment(**order).id, "the same key pays once")

        self.assertEqual(Status.SUCCEEDED, self.settled(payment).status)
        self.assertEqual(Status.SUCCEEDED, p.refresh_payment(payment.id).status)
        first = p.list_payment_transitions(payment.id)[0]
        self.assertEqual((None, Status.PENDING), (first.from_, first.to))
        self.assertIn(payment.id, [x.id for x in p.list_payments(limit=100)])
        self.assertNotIn("670000000", p.get_checkout(payment.id).phone)

        refund = self.settled(p.create_refund(payment.id, amount=5000, reason="Article returned"))
        self.assertEqual((Status.SUCCEEDED, payment.id, 5000), (refund.status, refund.payment_id, refund.amount))
        self.assertEqual(5000, p.get_payment(payment.id).amount_refunded)
        self.assertEqual(refund.id, p.list_payment_refunds(payment.id)[0].id)
        self.assertIn(refund.id, [x.id for x in p.list_refunds()])
        self.assertEqual(refund.id, p.refresh_refund(refund.id).id)
        self.assertTrue(p.list_refund_transitions(refund.id))
        self.assertEqual(10000, p.create_refund(payment.id).amount, "without an amount, what is left")

    def test_a_payout(self):
        payout = self.settled(self.p.create_payout(amount=2000, currency="XAF", phone="+237670000000"))
        self.assertEqual((Status.SUCCEEDED, TransactionKind.PAYOUT), (payout.status, payout.object))
        self.assertIn(payout.id, [x.id for x in self.p.list_payouts()])
        self.assertEqual(payout.id, self.p.refresh_payout(payout.id).id)
        self.assertTrue(self.p.list_payout_transitions(payout.id))

    def test_failures(self):
        for suffix, code in ("0001", FailureCode.INSUFFICIENT_FUNDS), ("0002", FailureCode.REJECTED_BY_USER), ("0006", FailureCode.INVALID_ACCOUNT):
            payment = self.settled(self.pay(f"+23767000{suffix}"))
            self.assertEqual((Status.FAILED, code), (payment.status, payment.failure_code))
        key = token_hex(8)
        first = self.pay("+237670000006", idempotency_key=f"{key}-1").id
        self.assertEqual(first, self.pay("+237670000006", idempotency_key=f"{key}-1").id, "the same key gives back the failed payment")
        self.assertNotEqual(first, self.pay("+237670000006", idempotency_key=f"{key}-2").id, "a new try needs a new key")

    def test_an_operator_with_a_page(self):
        payment = self.p.create_payment(amount=500, currency="XOF", phone="+221770000009", operator="wave")
        self.assertTrue(payment.next_action.url.endswith(f"/checkout/{payment.id}"))
        self.assertEqual(Status.SUCCEEDED, self.p.approve_simulated(payment.id).status)
        self.assertEqual(Status.FAILED, self.p.decline_simulated(self.pay("+237670000009").id).status)

    def test_errors(self):
        cases = [
            (400, ErrorType.INVALID_REQUEST, lambda: self.p.create_payment(amount=0, currency="XAF", phone="+237670000000")),
            (404, ErrorType.NOT_FOUND, lambda: self.p.get_payment("pay_unknown")),
            (502, ErrorType.OPERATOR_ERROR, lambda: self.pay("+237670000011")),
            (401, ErrorType.AUTHENTICATION_ERROR, Passerelle(URL, "wrong").list_payments),
        ]
        for status, type, call in cases:
            with self.subTest(status), self.assertRaises(ApiError) as caught:
                call()
            self.assertEqual((status, type), (caught.exception.status, caught.exception.type))
        key = token_hex(8)
        self.pay("+237670000000", idempotency_key=key)
        with self.assertRaisesRegex(ApiError, "already used with a different request"):
            self.p.create_payment(amount=600, currency="XAF", phone="+237670000000", idempotency_key=key)

    def test_the_rest(self):
        self.p.health()
        self.assertIn(Operator.MTN_MOMO, [o.operator for o in self.p.list_operators()])
        self.assertIn("insufficient_funds", [s.name for s in self.p.list_scenarios()])


if __name__ == "__main__":
    unittest.main()
