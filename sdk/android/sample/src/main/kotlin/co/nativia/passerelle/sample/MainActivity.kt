package co.nativia.passerelle.sample

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import co.nativia.passerelle.Checkout
import co.nativia.passerelle.HttpPaymentBackend
import co.nativia.passerelle.PaymentResult
import co.nativia.passerelle.ui.PaymentSheetDialog

/**
 * Pays against `npx @nativia/passerelle dev` running on your computer. The emulator sees it at
 * 10.0.2.2. A real app sends createUrl to its own backend, which holds the secret key: here the
 * simulator's dev key stands in for that backend, which you must never do in production.
 */
class MainActivity : ComponentActivity() {
    private val backend = HttpPaymentBackend(
        createUrl = "http://10.0.2.2:8787/v1/payments",
        passerelleUrl = "http://10.0.2.2:8787",
        headers = { mapOf("Authorization" to "Bearer sk_test_passerelle") },
    )

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            var paying by remember { mutableStateOf(false) }
            var last by remember { mutableStateOf("No payment yet") }
            Column(Modifier.fillMaxSize().background(Color(0xFFF8FAFC)).padding(34.dp), verticalArrangement = Arrangement.spacedBy(21.dp)) {
                BasicText("Boutique Akwa · 15 000 FCFA")
                BasicText("Pay with mobile money", Modifier.clickable { paying = true }.background(Color(0xFF1D4EF5)).padding(21.dp))
                BasicText(last)
            }
            if (paying) {
                PaymentSheetDialog(
                    checkout = Checkout(amount = 15000, currency = "XAF", merchant = "Boutique Akwa", reference = "CMD-1042"),
                    backend = backend,
                    onResult = { result ->
                        paying = false
                        last = when (result) {
                            is PaymentResult.Succeeded -> "Paid: ${result.payment.id}"
                            is PaymentResult.Failed -> "Failed: ${result.payment.failureCode}"
                            is PaymentResult.Expired -> "Expired"
                            is PaymentResult.Cancelled -> "Cancelled"
                        }
                    },
                )
            }
        }
    }
}
