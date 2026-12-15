package co.nativia.passerelle

/** A backend that answers from memory: each status read moves to the next scripted status. */
class FakeBackend(
    private val statuses: List<PaymentStatus> = listOf(PaymentStatus.Pending, PaymentStatus.Succeeded),
    private val failureCode: String? = null,
    private val failCreate: Boolean = false,
    private val failReads: Int = 0,
) : PaymentBackend {
    var created: PaymentRequest? = null
    private var reads = 0
    private var payment: Payment? = null

    override suspend fun createPayment(request: PaymentRequest): Payment {
        if (failCreate) throw PaymentException("offline")
        created = request
        return Payment(
            id = "pay_01JF8Z3K", amount = request.amount, currency = request.currency, operator = request.operator,
            phone = "+237 6•• ••• •00", status = PaymentStatus.Pending, reference = request.reference,
            expiresAt = "2099-01-01T00:00:00.000Z",
        ).also { payment = it }
    }

    override suspend fun getPayment(id: String): Payment {
        reads++
        if (reads <= failReads) throw PaymentException("timeout")
        val next = statuses[minOf(reads - failReads, statuses.lastIndex)]
        return payment!!.copy(status = next, failureCode = if (next == PaymentStatus.Failed) failureCode else null).also { payment = it }
    }
}
