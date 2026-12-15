package co.nativia.passerelle

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONException
import org.json.JSONObject

/**
 * Where the sheet creates payments and reads their status.
 *
 * The app never holds the Passerelle secret key: it asks **your** backend to create the payment,
 * and your backend calls `POST /v1/payments` with the key. Implement this interface to plug in your
 * own API client, or use [HttpPaymentBackend].
 */
public interface PaymentBackend {
    public suspend fun createPayment(request: PaymentRequest): Payment

    public suspend fun getPayment(id: String): Payment
}

/**
 * A ready made [PaymentBackend] over HTTP, with no dependency.
 *
 * - Creation: `POST createUrl` with `{"amount", "currency", "phone", "operator", "reference"}`.
 *   Your endpoint checks the order, calls Passerelle with its secret key and returns the payment
 *   JSON as Passerelle sent it.
 * - Status: `GET {passerelleUrl}/v1/checkout/{id}`, the public view Passerelle serves without any
 *   key (amount, status, masked number). Pass `statusUrl` to read it from your backend instead.
 *
 * @param headers Called before each request, e.g. to add your user's session token.
 */
public class HttpPaymentBackend(
    private val createUrl: String,
    private val passerelleUrl: String? = null,
    private val statusUrl: ((String) -> String)? = null,
    private val headers: () -> Map<String, String> = { emptyMap() },
    private val connectTimeoutMs: Int = 10_000,
    private val readTimeoutMs: Int = 20_000,
) : PaymentBackend {
    init {
        require(passerelleUrl != null || statusUrl != null) { "Give passerelleUrl or statusUrl" }
    }

    override suspend fun createPayment(request: PaymentRequest): Payment {
        val body = JSONObject()
            .put("amount", request.amount)
            .put("currency", request.currency)
            .put("phone", request.phone)
            .put("operator", request.operator.id)
            .apply { request.reference?.let { put("reference", it) } }
        return parsePayment(send("POST", createUrl, body.toString()))
    }

    override suspend fun getPayment(id: String): Payment {
        val url = statusUrl?.invoke(id) ?: "${passerelleUrl!!.trimEnd('/')}/v1/checkout/$id"
        return parsePayment(send("GET", url, null))
    }

    private suspend fun send(method: String, url: String, body: String?): String = withContext(Dispatchers.IO) {
        val conn = (URL(url).openConnection() as HttpURLConnection)
        try {
            conn.requestMethod = method
            conn.connectTimeout = connectTimeoutMs
            conn.readTimeout = readTimeoutMs
            conn.setRequestProperty("Accept", "application/json")
            for ((k, v) in headers()) conn.setRequestProperty(k, v)
            if (body != null) {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json")
                conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            }
            val code = conn.responseCode
            val text = (if (code in 200..299) conn.inputStream else conn.errorStream)?.use { it.readBytes().toString(Charsets.UTF_8) }.orEmpty()
            if (code !in 200..299) throw errorFrom(code, text)
            text
        } catch (e: IOException) {
            throw PaymentException("Network error: ${e.message}", retryable = true, cause = e)
        } finally {
            conn.disconnect()
        }
    }

    private fun errorFrom(code: Int, text: String): PaymentException {
        val message = try {
            JSONObject(text).optJSONObject("error")?.optString("message")
        } catch (_: JSONException) {
            null
        }
        return PaymentException("HTTP $code: ${message ?: text.take(200)}", retryable = code >= 500 || code == 429)
    }

    internal companion object {
        fun parsePayment(text: String): Payment {
            try {
                val o = JSONObject(text)
                val next = o.optJSONObject("next_action")
                return Payment(
                    id = o.getString("id"),
                    amount = o.getLong("amount"),
                    currency = o.getString("currency"),
                    operator = Operator.fromId(o.optString("operator")),
                    phone = o.optString("phone"),
                    status = PaymentStatus.fromId(o.getString("status")),
                    failureCode = o.optStringOrNull("failure_code"),
                    reference = o.optStringOrNull("reference"),
                    redirectUrl = next?.optStringOrNull("url"),
                    expiresAt = o.optStringOrNull("expires_at"),
                )
            } catch (e: JSONException) {
                throw PaymentException("Unexpected response: ${e.message}", retryable = false, cause = e)
            }
        }

        private fun JSONObject.optStringOrNull(key: String): String? = if (isNull(key) || !has(key)) null else optString(key)
    }
}
