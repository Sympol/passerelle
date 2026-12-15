package co.nativia.passerelle.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import co.nativia.passerelle.Checkout
import co.nativia.passerelle.Money
import co.nativia.passerelle.Operator
import co.nativia.passerelle.Payment
import co.nativia.passerelle.PaymentBackend
import co.nativia.passerelle.PaymentResult
import co.nativia.passerelle.PaymentSheetController
import co.nativia.passerelle.PaymentStatus
import co.nativia.passerelle.R
import co.nativia.passerelle.SheetState

/**
 * The payment sheet as a bottom sheet over your screen.
 *
 * ```
 * if (paying) PaymentSheetDialog(
 *     checkout = Checkout(amount = 15000, currency = "XAF", merchant = "Boutique Akwa", reference = "CMD-1042"),
 *     backend = HttpPaymentBackend(createUrl = "https://shop.example/api/pay", passerelleUrl = "https://pay.example"),
 *     onResult = { paying = false; handle(it) },
 * )
 * ```
 */
@Composable
public fun PaymentSheetDialog(checkout: Checkout, backend: PaymentBackend, onResult: (PaymentResult) -> Unit) {
    val scope = rememberCoroutineScope()
    val controller = remember(checkout, backend) { PaymentSheetController(checkout, backend, scope) }
    Dialog(
        onDismissRequest = { onResult(PaymentResult.Cancelled(controller.payment)) },
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false),
    ) {
        PasserelleTheme {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.BottomCenter) {
                PaymentSheet(controller, onResult, Modifier.widthIn(max = 480.dp))
            }
        }
    }
}

/** The sheet's content, to place yourself (a screen, your own sheet, a dialog). */
@Composable
public fun PaymentSheet(controller: PaymentSheetController, onResult: (PaymentResult) -> Unit, modifier: Modifier = Modifier) {
    val c = PasserelleTheme.colors
    val checkout = controller.checkout
    val french = LocalConfiguration.current.locales[0].language == "fr"
    DisposableEffect(controller) { onDispose { controller.stop() } }

    Column(
        modifier
            .fillMaxWidth()
            .clip(Shapes.sheet)
            .background(c.surface)
            .navigationBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(start = Space.s6, end = Space.s6, top = Space.s5, bottom = Space.s6),
    ) {
        // Grabber: a short line on the golden ratio of the minor corner.
        Box(Modifier.align(Alignment.CenterHorizontally).width(34.dp).height(5.dp).clip(Shapes.badge).background(c.lineStrong))
        Spacer(Modifier.height(Space.s6))
        Header(checkout, french)
        Spacer(Modifier.height(Space.s6))
        AnimatedContent(controller.state::class, transitionSpec = { fadeIn(tween(377)) togetherWith fadeOut(tween(233)) }, label = "step") {
            when (val s = controller.state) {
                is SheetState.Entering -> EnterStep(controller, s, french, onCancel = { onResult(PaymentResult.Cancelled(null)) })
                is SheetState.Sending -> EnterStep(controller, SheetState.Entering(s.operator, s.digits), french, sending = true, onCancel = {})
                is SheetState.Waiting -> WaitStep(controller, s, onCancel = { onResult(PaymentResult.Cancelled(s.payment)) })
                is SheetState.Done -> DoneStep(controller, s.payment, onResult)
            }
        }
    }
}

@Composable
private fun Header(checkout: Checkout, french: Boolean) {
    val c = PasserelleTheme.colors
    Column {
        Text(stringResource(R.string.pas_paying), PasserelleTheme.type.caption, c.textMuted)
        Text(checkout.merchant, PasserelleTheme.type.lead.copy(fontWeight = FontWeight.SemiBold), modifier = Modifier.semantics { heading() })
        Spacer(Modifier.height(Space.s5))
        AmountText(checkout.amount, checkout.currency, french)
    }
}

@Composable
private fun EnterStep(controller: PaymentSheetController, s: SheetState.Entering, french: Boolean, onCancel: () -> Unit, sending: Boolean = false) {
    val c = PasserelleTheme.colors
    val checkout = controller.checkout
    val total = "${Money.formatAmount(checkout.amount, checkout.currency, french)} ${Money.currencyLabel(checkout.currency)}"
    Column {
        if (checkout.operators.size > 1) {
            FieldLabel(stringResource(R.string.pas_operator))
            OperatorChoice(checkout.operators, s.operator, controller::selectOperator)
            Spacer(Modifier.height(Space.s6))
        }
        PhoneField(
            label = stringResource(R.string.pas_phone),
            country = checkout.country,
            digits = s.digits,
            onChange = controller::typeNumber,
            onDone = controller::pay,
            hint = stringResource(R.string.pas_phone_hint),
            error = s.error?.let { if (it == "generic") stringResource(R.string.pas_error_generic) else it },
        )
        Spacer(Modifier.height(Space.s7))
        PasButton(
            if (sending) stringResource(R.string.pas_sending) else stringResource(R.string.pas_pay, total),
            onClick = controller::pay,
            enabled = controller.canPay && !sending,
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(Space.s4))
        PasButton(stringResource(R.string.pas_cancel), onCancel, Modifier.fillMaxWidth(), primary = false, enabled = !sending)
        Spacer(Modifier.height(Space.s6))
        Text(stringResource(R.string.pas_never_pin), PasserelleTheme.type.caption, c.textMuted, Modifier.fillMaxWidth(), TextAlign.Center)
    }
}

@Composable
private fun WaitStep(controller: PaymentSheetController, s: SheetState.Waiting, onCancel: () -> Unit) {
    val c = PasserelleTheme.colors
    val p = s.payment
    val uri = LocalUriHandler.current
    // Non-breaking spaces keep the masked number on one line.
    val phone = p.phone.replace(' ', '\u00A0')
    // Unconfirmed: no countdown and no way to pay again, since paying twice could charge twice.
    val unconfirmed = p.status == PaymentStatus.Unconfirmed
    val title = stringResource(if (unconfirmed) R.string.pas_status_unconfirmed else R.string.pas_status_pending)
    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
        Crossing(PaymentStatus.Pending, title, Modifier.width(89.dp))
        Spacer(Modifier.height(Space.s6))
        Text(
            title,
            PasserelleTheme.type.title,
            align = TextAlign.Center,
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        )
        Spacer(Modifier.height(Space.s4))
        Text(
            if (unconfirmed) stringResource(R.string.pas_detail_unconfirmed) else instructions(p.operator, phone),
            PasserelleTheme.type.body,
            c.textMuted,
            align = TextAlign.Center,
        )
        if (s.secondsLeft != null && !unconfirmed) {
            Spacer(Modifier.height(Space.s5))
            val m = s.secondsLeft / 60
            val sec = (s.secondsLeft % 60).toString().padStart(2, '0')
            Box(Modifier.clip(Shapes.badge).background(c.pendingSurface).padding(horizontal = Space.s5, vertical = Space.s3)) {
                Text(stringResource(R.string.pas_expires_in, "$m:$sec"), PasserelleTheme.type.mono, c.pending)
            }
        }
        if (s.offline) {
            Spacer(Modifier.height(Space.s4))
            Text(stringResource(R.string.pas_offline), PasserelleTheme.type.caption, c.textMuted, align = TextAlign.Center)
        }
        Spacer(Modifier.height(Space.s7))
        val redirect = p.redirectUrl
        if (redirect != null && p.operator != null && !unconfirmed) {
            PasButton(stringResource(R.string.pas_open_operator, p.operator.displayName), { uri.openUri(redirect) }, Modifier.fillMaxWidth())
            Spacer(Modifier.height(Space.s4))
            PasButton(stringResource(R.string.pas_check_again), controller::refreshNow, Modifier.fillMaxWidth(), primary = false)
        } else {
            PasButton(stringResource(R.string.pas_check_again), controller::refreshNow, Modifier.fillMaxWidth(), primary = false)
        }
        Spacer(Modifier.height(Space.s4))
        Text(
            stringResource(if (unconfirmed) R.string.pas_close else R.string.pas_cancel),
            PasserelleTheme.type.button,
            c.textMuted,
            Modifier.clip(Shapes.buttonSecondary).clickable(role = Role.Button, onClick = onCancel).padding(Space.s4),
        )
    }
}

@Composable
private fun DoneStep(controller: PaymentSheetController, p: Payment, onResult: (PaymentResult) -> Unit) {
    val c = PasserelleTheme.colors
    val ok = p.status == PaymentStatus.Succeeded
    val title = when (p.status) {
        PaymentStatus.Succeeded -> R.string.pas_status_succeeded
        PaymentStatus.Expired -> R.string.pas_status_expired
        else -> R.string.pas_status_failed
    }
    val detail = when {
        ok -> stringResource(R.string.pas_detail_succeeded)
        p.status == PaymentStatus.Expired -> stringResource(R.string.pas_detail_expired)
        else -> listOfNotNull(failureReason(p.failureCode), stringResource(R.string.pas_detail_failed)).joinToString(" ")
    }
    val result = when (p.status) {
        PaymentStatus.Succeeded -> PaymentResult.Succeeded(p)
        PaymentStatus.Expired -> PaymentResult.Expired(p)
        else -> PaymentResult.Failed(p)
    }
    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
        Crossing(p.status, stringResource(title), Modifier.width(89.dp))
        Spacer(Modifier.height(Space.s6))
        Text(stringResource(title), PasserelleTheme.type.title, align = TextAlign.Center, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Assertive })
        Spacer(Modifier.height(Space.s4))
        Text(detail, PasserelleTheme.type.body, c.textMuted, align = TextAlign.Center)
        Spacer(Modifier.height(Space.s6))
        Box(Modifier.fillMaxWidth().height(1.dp).background(c.line))
        Spacer(Modifier.height(Space.s4))
        p.reference?.let { SummaryRow(stringResource(R.string.pas_reference), it, mono = true) }
        p.operator?.let { SummaryRow(stringResource(R.string.pas_summary_operator), it.displayName) }
        if (p.phone.isNotBlank()) SummaryRow(stringResource(R.string.pas_summary_number), p.phone, mono = true)
        Spacer(Modifier.height(Space.s4))
        Box(Modifier.fillMaxWidth().height(1.dp).background(c.line))
        Spacer(Modifier.height(Space.s7))
        if (ok) {
            PasButton(stringResource(R.string.pas_close), { onResult(result) }, Modifier.fillMaxWidth())
        } else {
            PasButton(stringResource(R.string.pas_retry), controller::retry, Modifier.fillMaxWidth())
            Spacer(Modifier.height(Space.s4))
            PasButton(stringResource(R.string.pas_close), { onResult(result) }, Modifier.fillMaxWidth(), primary = false)
        }
    }
}

@Composable
private fun instructions(operator: Operator?, phone: String): String = when (operator) {
    Operator.MtnMomo -> stringResource(R.string.pas_instructions_mtn_momo, phone)
    Operator.OrangeMoney -> stringResource(R.string.pas_instructions_orange_money)
    Operator.Wave -> stringResource(R.string.pas_instructions_wave)
    Operator.Mpesa -> stringResource(R.string.pas_instructions_mpesa, phone)
    else -> stringResource(R.string.pas_instructions_default, phone)
}

@Composable
private fun failureReason(code: String?): String? = when (code) {
    "insufficient_funds" -> stringResource(R.string.pas_failure_insufficient_funds)
    "rejected_by_user" -> stringResource(R.string.pas_failure_rejected_by_user)
    "invalid_account" -> stringResource(R.string.pas_failure_invalid_account)
    "limit_exceeded" -> stringResource(R.string.pas_failure_limit_exceeded)
    else -> null
}
