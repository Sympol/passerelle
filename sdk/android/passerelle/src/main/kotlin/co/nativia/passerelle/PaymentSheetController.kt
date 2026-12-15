package co.nativia.passerelle

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/** What the merchant asks for. The customer only chooses the operator and types the number. */
@Immutable
public data class Checkout(
    val amount: Long,
    val currency: String,
    val merchant: String,
    val reference: String? = null,
    val country: Country = Country.Cameroon,
    val operators: List<Operator> = country.operators,
)

/** Every screen the sheet can show. */
@Immutable
public sealed interface SheetState {
    public data class Entering(
        val operator: Operator?,
        val digits: String,
        /** Shown under the number field when the last attempt failed before reaching the phone. */
        val error: String? = null,
    ) : SheetState

    public data class Sending(val operator: Operator, val digits: String) : SheetState

    public data class Waiting(
        val payment: Payment,
        val secondsLeft: Int?,
        /** `true` while the status could not be read: the sheet says so and keeps trying. */
        val offline: Boolean = false,
    ) : SheetState

    public data class Done(val payment: Payment) : SheetState
}

/**
 * The sheet's logic, without any UI: create the payment, follow it until a final status, and
 * survive slow or flaky networks (a failed status read is retried, never shown as a failure).
 *
 * Keep it in your ViewModel to survive configuration changes, or let [PaymentSheet] create one.
 */
@Stable
public class PaymentSheetController(
    public val checkout: Checkout,
    private val backend: PaymentBackend,
    private val scope: CoroutineScope,
    private val clock: () -> Long = { System.currentTimeMillis() },
    private val firstPollMs: Long = 1_000,
    private val maxPollMs: Long = 5_000,
) {
    public var state: SheetState by mutableStateOf(SheetState.Entering(checkout.operators.singleOrNull(), ""))
        internal set

    private var job: Job? = null

    /** The payment once it was created, even if the customer leaves before the end. */
    public val payment: Payment?
        get() = when (val s = state) {
            is SheetState.Waiting -> s.payment
            is SheetState.Done -> s.payment
            else -> null
        }

    public fun selectOperator(operator: Operator) {
        val s = state as? SheetState.Entering ?: return
        state = s.copy(operator = operator, error = null)
    }

    public fun typeNumber(input: String) {
        val s = state as? SheetState.Entering ?: return
        val digits = Phone.digits(input, checkout.country)
        val detected = Phone.detectOperator(digits, checkout.country)?.takeIf { it in checkout.operators }
        val operator = if (s.digits.isEmpty() || s.operator == null || detected != null) detected ?: s.operator else s.operator
        state = s.copy(digits = digits, operator = operator, error = null)
    }

    public val canPay: Boolean
        get() = (state as? SheetState.Entering)?.let { it.operator != null && Phone.isComplete(it.digits, checkout.country) } == true

    public fun pay() {
        val s = state as? SheetState.Entering ?: return
        val operator = s.operator ?: return
        if (!Phone.isComplete(s.digits, checkout.country)) return
        state = SheetState.Sending(operator, s.digits)
        job?.cancel()
        job = scope.launch {
            val request = PaymentRequest(checkout.amount, checkout.currency, Phone.e164(s.digits, checkout.country), operator, checkout.reference)
            val created = try {
                backend.createPayment(request)
            } catch (e: PaymentException) {
                state = SheetState.Entering(operator, s.digits, error = e.customerMessage ?: GENERIC_ERROR)
                return@launch
            }
            follow(created)
        }
    }

    /** After a failure or an expiry: back to the form, number kept, to send a new request. */
    public fun retry() {
        val p = (state as? SheetState.Done)?.payment ?: return
        if (p.status == PaymentStatus.Succeeded) return
        state = SheetState.Entering(p.operator, lastDigits)
    }

    /** Asks for the status right now, e.g. when the customer comes back from the operator app. */
    public fun refreshNow() {
        val p = (state as? SheetState.Waiting)?.payment ?: return
        job?.cancel()
        job = scope.launch { follow(p) }
    }

    public fun stop() {
        job?.cancel()
    }

    private var lastDigits = ""

    private suspend fun follow(initial: Payment) {
        lastDigits = (state as? SheetState.Sending)?.digits ?: lastDigits
        var payment = initial
        var interval = firstPollMs
        state = SheetState.Waiting(payment, secondsLeft(payment))
        while (scope.isActive && !payment.status.isFinal) {
            delay(interval)
            try {
                payment = backend.getPayment(payment.id)
                state = SheetState.Waiting(payment, secondsLeft(payment), offline = false)
            } catch (e: PaymentException) {
                state = SheetState.Waiting(payment, secondsLeft(payment), offline = true)
            }
            interval = minOf((interval * 1.5).toLong(), maxPollMs)
        }
        state = SheetState.Done(payment)
    }

    private fun secondsLeft(p: Payment): Int? {
        val at = p.expiresAt?.let { parseInstant(it) } ?: return null
        return maxOf(0, ((at - clock()) / 1000).toInt())
    }

    internal companion object {
        const val GENERIC_ERROR = "generic"

        /** ISO 8601 as Passerelle writes it ("2026-12-15T09:05:00.000Z"), without java.time (API 26). */
        fun parseInstant(text: String): Long? {
            for (pattern in listOf("yyyy-MM-dd'T'HH:mm:ss.SSSX", "yyyy-MM-dd'T'HH:mm:ssX")) {
                val f = SimpleDateFormat(pattern, Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
                runCatching { return f.parse(text)?.time }
            }
            return null
        }
    }
}
