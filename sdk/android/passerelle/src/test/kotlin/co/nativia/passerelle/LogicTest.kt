package co.nativia.passerelle

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class LogicTest {
    @Test fun formatsAmounts() {
        assertEquals("15 000", Money.formatAmount(15000, "XAF", french = true))
        assertEquals("15,000", Money.formatAmount(15000, "XAF", french = false))
        assertEquals("1 500,00", Money.formatAmount(150000, "KES", french = true))
        assertEquals("FCFA", Money.currencyLabel("xof"))
        assertEquals("KES", Money.currencyLabel("KES"))
    }

    @Test fun readsPhoneNumbers() {
        val cm = Country.Cameroon
        assertEquals("670000000", Phone.digits("+237 6 70 00 00 00", cm))
        assertEquals("6 70 00 00 00", Phone.format("670000000", cm))
        assertEquals("6 70", Phone.format("670", cm))
        assertEquals("+237670000000", Phone.e164("670000000", cm))
        assertEquals("712345678", Phone.digits("0712 345 678", Country.Kenya))
        assertEquals(Operator.MtnMomo, Phone.detectOperator("670000000", cm))
        assertEquals(Operator.OrangeMoney, Phone.detectOperator("690000000", cm))
        assertEquals(Operator.OrangeMoney, Phone.detectOperator("0700000000", Country.IvoryCoast))
        assertNull(Phone.detectOperator("620000000", cm))
    }

    @Test fun parsesPasserelleJson() {
        val p = HttpPaymentBackend.parsePayment(
            """{"id":"pay_1","amount":500,"currency":"XAF","operator":"wave","phone":"+221 7•• ••• •00","status":"pending",
               "failure_code":null,"reference":null,"next_action":{"type":"redirect","url":"https://pay.wave.com/c/1"},"expires_at":"2026-12-15T09:05:00.000Z"}""",
        )
        assertEquals(Operator.Wave, p.operator)
        assertEquals("https://pay.wave.com/c/1", p.redirectUrl)
        assertNull(p.reference)
        assertNull(p.failureCode)
        assertEquals(PaymentStatus.Pending, p.status)
    }

    @Test fun parsesIsoInstants() {
        assertEquals(4070908800000L, PaymentSheetController.parseInstant("2099-01-01T00:00:00.000Z"))
        assertEquals(4070908800000L, PaymentSheetController.parseInstant("2099-01-01T00:00:00Z"))
    }

    private fun TestScope.controller(backend: PaymentBackend, checkout: Checkout = Checkout(15000, "XAF", "Boutique Akwa", "CMD-1042")) =
        PaymentSheetController(checkout, backend, this, clock = { 0L }, firstPollMs = 10, maxPollMs = 20)

    @Test fun paysAndFollowsUntilSucceeded() = runTest {
        val backend = FakeBackend()
        val c = controller(backend)
        assertFalse(c.canPay)
        c.typeNumber("6 70 00 00 00")
        assertEquals(Operator.MtnMomo, (c.state as SheetState.Entering).operator)
        assertTrue(c.canPay)
        c.pay()
        advanceUntilIdle()
        assertEquals("+237670000000", backend.created?.phone)
        assertEquals("CMD-1042", backend.created?.reference)
        val done = c.state as SheetState.Done
        assertEquals(PaymentStatus.Succeeded, done.payment.status)
    }

    @Test fun keepsWaitingThroughFlakyStatusReads() = runTest {
        val c = controller(FakeBackend(failReads = 2))
        c.typeNumber("690000000")
        c.pay()
        advanceUntilIdle()
        assertEquals(PaymentStatus.Succeeded, (c.state as SheetState.Done).payment.status)
    }

    @Test fun followsAnUnconfirmedPaymentUntilTheOperatorAnswers() = runTest {
        val c = controller(FakeBackend(statuses = listOf(PaymentStatus.Pending, PaymentStatus.Unconfirmed, PaymentStatus.Succeeded)))
        c.typeNumber("670000000")
        c.pay()
        advanceUntilIdle()
        assertEquals(PaymentStatus.Succeeded, (c.state as SheetState.Done).payment.status)
        assertFalse(PaymentStatus.fromId("unconfirmed").isFinal)
    }

    @Test fun returnsToTheFormWhenTheRequestCannotLeave() = runTest {
        val c = controller(FakeBackend(failCreate = true))
        c.typeNumber("670000000")
        c.pay()
        advanceUntilIdle()
        val s = c.state as SheetState.Entering
        assertEquals("670000000", s.digits)
        assertEquals("generic", s.error)
    }

    @Test fun retriesAfterAFailureWithTheSameNumber() = runTest {
        val c = controller(FakeBackend(listOf(PaymentStatus.Failed), failureCode = "insufficient_funds"))
        c.typeNumber("670000000")
        c.pay()
        advanceUntilIdle()
        assertEquals("insufficient_funds", (c.state as SheetState.Done).payment.failureCode)
        c.retry()
        assertEquals("670000000", (c.state as SheetState.Entering).digits)
    }

    @Test fun lettersAndAChosenOperatorStay() = runTest {
        val c = controller(FakeBackend())
        c.selectOperator(Operator.OrangeMoney)
        c.typeNumber("6a2b0")
        val s = c.state as SheetState.Entering
        assertEquals("620", s.digits)
        assertEquals(Operator.OrangeMoney, s.operator)
    }
}
