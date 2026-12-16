package co.nativia.passerelle

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.requestFocus
import androidx.compose.ui.unit.dp
import co.nativia.passerelle.ui.LocalOperatorLogo
import co.nativia.passerelle.ui.PasserelleColors
import co.nativia.passerelle.ui.PasserelleTheme
import co.nativia.passerelle.ui.PaymentSheet
import com.github.takahirom.roborazzi.captureRoboImage
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * Pictures of every step of the sheet, light and dark, French and English, written to
 * passerelle/screenshots/. Run: ./gradlew :passerelle:recordRoborazziDebug
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "fr-w390dp-h844dp-xxhdpi")
class SheetScreenshots {
    @get:Rule val compose = createComposeRule()

    private val checkout = Checkout(amount = 15000, currency = "XAF", merchant = "Boutique Akwa", reference = "CMD-1042")
    private val pending = Payment(
        id = "pay_01JF8Z3K", amount = 15000, currency = "XAF", operator = Operator.MtnMomo, phone = "+237 6•• ••• •00",
        status = PaymentStatus.Pending, reference = "CMD-1042", expiresAt = null,
    )

    private fun shoot(
        name: String,
        dark: Boolean = false,
        checkout: Checkout = this.checkout,
        neutralMarks: Boolean = false,
        focusNumber: Boolean = false,
        state: (PaymentSheetController) -> Unit,
    ) {
        compose.setContent {
            if (neutralMarks) {
                CompositionLocalProvider(LocalOperatorLogo provides null) { Screen(dark, checkout) { c -> state(c) } }
            } else {
                Screen(dark, checkout) { c -> state(c) }
            }
        }
        if (focusNumber) compose.onNode(hasSetTextAction()).requestFocus()
        compose.mainClock.advanceTimeBy(2_000)
        compose.onRoot().captureRoboImage("screenshots/$name.png")
    }

    @Composable
    private fun Screen(dark: Boolean, checkout: Checkout, setup: (PaymentSheetController) -> Unit) {
        val scope = rememberCoroutineScope()
        val controller = remember { PaymentSheetController(checkout, FakeBackend(), scope).also(setup) }
        PasserelleTheme(if (dark) PasserelleColors.Dark else PasserelleColors.Light) {
            val c = PasserelleTheme.colors
            // The app behind the sheet, dimmed by the scrim.
            Box(Modifier.fillMaxSize().background(c.bg).background(c.scrim), contentAlignment = Alignment.BottomCenter) {
                PaymentSheet(controller, onResult = {}, modifier = Modifier.padding(top = 34.dp))
            }
        }
    }

    @Test fun enterEmpty() = shoot("1-saisie") { }

    @Test fun enterFilled() = shoot("2-saisie-remplie") { it.typeNumber("670000000") }

    @Test fun enterError() = shoot("3-erreur") {
        it.typeNumber("670000000")
        it.state = SheetState.Entering(Operator.MtnMomo, "670000000", error = "generic")
    }

    @Test fun waiting() = shoot("4-attente") { it.state = SheetState.Waiting(pending, secondsLeft = 237) }

    @Test fun unconfirmed() = shoot("10-non-confirme") {
        it.state = SheetState.Waiting(pending.copy(status = PaymentStatus.Unconfirmed), secondsLeft = 0)
    }

    @Test fun succeeded() = shoot("5-paye") { it.state = SheetState.Done(pending.copy(status = PaymentStatus.Succeeded)) }

    @Test fun failed() = shoot("6-echec") {
        it.state = SheetState.Done(pending.copy(status = PaymentStatus.Failed, failureCode = "insufficient_funds"))
    }

    @Test fun enterDark() = shoot("7-saisie-sombre", dark = true) { it.typeNumber("690000000") }

    @Test fun waitingDark() = shoot("8-attente-sombre", dark = true) { it.state = SheetState.Waiting(pending, secondsLeft = 237) }

    @Config(qualifiers = "en-w390dp-h844dp-xxhdpi")
    @Test fun englishWave() = shoot("9-wave-anglais") {
        it.state = SheetState.Waiting(pending.copy(operator = Operator.Wave, redirectUrl = "https://pay.wave.com/c/1"), secondsLeft = 180)
    }

    @Test fun allOperators() = shoot(
        "10-operateurs",
        checkout = checkout.copy(operators = listOf(Operator.MtnMomo, Operator.OrangeMoney, Operator.Wave, Operator.Mpesa)),
    ) { it.selectOperator(Operator.Wave) }

    @Test fun allOperatorsDark() = shoot(
        "11-operateurs-sombre",
        dark = true,
        checkout = checkout.copy(operators = listOf(Operator.MtnMomo, Operator.OrangeMoney, Operator.Wave, Operator.Mpesa)),
    ) { it.selectOperator(Operator.Mpesa) }

    private val sixOperators = checkout.copy(operators = Operator.entries)

    @Test fun neutralMarks() = shoot("12-marques-neutres", checkout = sixOperators, neutralMarks = true) { it.selectOperator(Operator.Wave) }

    @Test fun neutralMarksDark() = shoot("13-marques-neutres-sombre", dark = true, checkout = sixOperators, neutralMarks = true) { it.selectOperator(Operator.Wave) }

    /** Moov Money has no logo: the sheet falls back to its neutral mark among the logos. */
    @Test fun sixOperators() = shoot("14-six-operateurs", checkout = sixOperators) { it.selectOperator(Operator.MoovMoney) }

    @Test fun numberFocused() = shoot("15-numero-actif", focusNumber = true) { it.typeNumber("6700") }

    @Test fun numberFocusedDark() = shoot("16-numero-actif-sombre", dark = true, focusNumber = true) { it.typeNumber("6700") }

    @Test fun expired() = shoot("17-expire") { it.state = SheetState.Done(pending.copy(status = PaymentStatus.Expired)) }

    @Test fun errorDark() = shoot("18-erreur-sombre", dark = true) {
        it.typeNumber("670000000")
        it.state = SheetState.Entering(Operator.MtnMomo, "670000000", error = "generic")
    }

    @Test fun failedDark() = shoot("19-echec-sombre", dark = true) {
        it.state = SheetState.Done(pending.copy(status = PaymentStatus.Failed, failureCode = "insufficient_funds"))
    }

    @Test fun succeededDark() = shoot("20-paye-sombre", dark = true) { it.state = SheetState.Done(pending.copy(status = PaymentStatus.Succeeded)) }

    @Test fun offline() = shoot("21-hors-ligne") { it.state = SheetState.Waiting(pending, secondsLeft = 65, offline = true) }

    @Config(qualifiers = "fr-w390dp-h844dp-xxhdpi", fontScale = 1.5f)
    @Test fun largeText() = shoot("22-texte-agrandi") { it.typeNumber("670000000") }
}
