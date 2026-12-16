package co.nativia.passerelle.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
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
import co.nativia.passerelle.ui.components.amount.PasAmount
import co.nativia.passerelle.ui.components.amount.models.AmountUiModel
import co.nativia.passerelle.ui.components.badge.PasBadge
import co.nativia.passerelle.ui.components.badge.models.BadgeUiModel
import co.nativia.passerelle.ui.components.button.PasButton
import co.nativia.passerelle.ui.components.button.models.ButtonUiModel
import co.nativia.passerelle.ui.components.crossing.PasCrossing
import co.nativia.passerelle.ui.components.crossing.models.CrossingUiModel
import co.nativia.passerelle.ui.components.crossing.models.PasCrossingState
import co.nativia.passerelle.ui.components.label.PasLabel
import co.nativia.passerelle.ui.components.label.models.LabelUiModel
import co.nativia.passerelle.ui.components.operatorchoice.PasOperatorChoice
import co.nativia.passerelle.ui.components.operatorchoice.models.OperatorChoiceUiModel
import co.nativia.passerelle.ui.components.operatorchoice.models.OperatorOptionUiModel
import co.nativia.passerelle.ui.components.phonefield.PasPhoneField
import co.nativia.passerelle.ui.components.phonefield.models.PhoneFieldUiModel
import co.nativia.passerelle.ui.components.summary.PasSummary
import co.nativia.passerelle.ui.components.summary.models.PasSummaryValue
import co.nativia.passerelle.ui.components.summary.models.SummaryRowUiModel
import co.nativia.passerelle.ui.components.summary.models.SummaryUiModel
import co.nativia.passerelle.ui.components.text.PasText
import co.nativia.passerelle.ui.components.text.models.PasTextAlign
import co.nativia.passerelle.ui.components.text.models.PasTextAnnounce
import co.nativia.passerelle.ui.components.text.models.PasTextStyle
import co.nativia.passerelle.ui.components.text.models.PasTextTone
import co.nativia.passerelle.ui.components.text.models.TextUiModel
import co.nativia.passerelle.ui.tokens.PasDuration
import co.nativia.passerelle.ui.tokens.PasSize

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
                PaymentSheet(controller, onResult, Modifier.widthIn(max = PasSize.sheetMaxWidth))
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
        Box(Modifier.align(Alignment.CenterHorizontally).width(PasSize.grabberWidth).height(PasSize.grabberHeight).clip(Shapes.badge).background(c.lineStrong))
        Spacer(Modifier.height(Space.s6))
        Header(checkout, french)
        Spacer(Modifier.height(Space.s6))
        AnimatedContent(controller.state::class, transitionSpec = { fadeIn(tween(PasDuration.stepIn)) togetherWith fadeOut(tween(PasDuration.stepOut)) }, label = "step") {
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
    val figures = Money.formatAmount(checkout.amount, checkout.currency, french)
    val unit = Money.currencyLabel(checkout.currency)
    Column {
        PasText(TextUiModel.Plain(stringResource(R.string.pas_paying), PasTextStyle.Caption, PasTextTone.Muted))
        PasText(TextUiModel.Plain(checkout.merchant, PasTextStyle.LeadStrong, heading = true))
        Spacer(Modifier.height(Space.s5))
        PasAmount(AmountUiModel.Display(figures, unit, contentDescription = "$figures $unit"))
    }
}

@Composable
private fun EnterStep(controller: PaymentSheetController, s: SheetState.Entering, french: Boolean, onCancel: () -> Unit, sending: Boolean = false) {
    val checkout = controller.checkout
    val total = "${Money.formatAmount(checkout.amount, checkout.currency, french)} ${Money.currencyLabel(checkout.currency)}"
    Column {
        if (checkout.operators.size > 1) {
            val operators = checkout.operators
            val logo = LocalOperatorLogo.current
            PasLabel(LabelUiModel.Field(stringResource(R.string.pas_operator)))
            PasOperatorChoice(
                OperatorChoiceUiModel.Grid(
                    options = operators.map { OperatorOptionUiModel(it.displayName, it.brand) },
                    selectedIndex = operators.indexOf(s.operator).takeIf { it >= 0 },
                ),
                onOptionSelected = { controller.selectOperator(operators[it]) },
                mark = logo?.let { draw -> { index -> draw(operators[index], PasSize.logo) } },
            )
            Spacer(Modifier.height(Space.s6))
        }
        val label = stringResource(R.string.pas_phone)
        val prefix = "+${checkout.country.callingCode}"
        PasPhoneField(
            PhoneFieldUiModel.National(
                label = label,
                prefix = prefix,
                digits = s.digits,
                groups = checkout.country.groups,
                contentDescription = "$label, $prefix",
                hint = stringResource(R.string.pas_phone_hint),
                error = s.error?.let { if (it == "generic") stringResource(R.string.pas_error_generic) else it },
            ),
            onValueChange = controller::typeNumber,
            onDone = controller::pay,
        )
        Spacer(Modifier.height(Space.s7))
        PasButton(
            ButtonUiModel.Primary(
                label = if (sending) stringResource(R.string.pas_sending) else stringResource(R.string.pas_pay, total),
                enabled = controller.canPay && !sending,
            ),
            onClick = controller::pay,
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(Space.s4))
        PasButton(ButtonUiModel.Secondary(stringResource(R.string.pas_cancel), enabled = !sending), onCancel, Modifier.fillMaxWidth())
        Spacer(Modifier.height(Space.s6))
        PasText(TextUiModel.Plain(stringResource(R.string.pas_never_pin), PasTextStyle.Caption, PasTextTone.Muted, PasTextAlign.Center), Modifier.fillMaxWidth())
    }
}

@Composable
private fun WaitStep(controller: PaymentSheetController, s: SheetState.Waiting, onCancel: () -> Unit) {
    val p = s.payment
    val uri = LocalUriHandler.current
    // Non-breaking spaces keep the masked number on one line.
    val phone = p.phone.replace(' ', '\u00A0')
    // Unconfirmed: no countdown and no way to pay again, since paying twice could charge twice.
    val unconfirmed = p.status == PaymentStatus.Unconfirmed
    val title = stringResource(if (unconfirmed) R.string.pas_status_unconfirmed else R.string.pas_status_pending)
    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
        PasCrossing(CrossingUiModel.Status(PasCrossingState.Waiting, title))
        Spacer(Modifier.height(Space.s6))
        PasText(TextUiModel.Plain(title, PasTextStyle.Title, align = PasTextAlign.Center, announce = PasTextAnnounce.Polite))
        Spacer(Modifier.height(Space.s4))
        PasText(
            TextUiModel.Plain(
                if (unconfirmed) stringResource(R.string.pas_detail_unconfirmed) else instructions(p.operator, phone),
                tone = PasTextTone.Muted,
                align = PasTextAlign.Center,
            ),
        )
        if (s.secondsLeft != null && !unconfirmed) {
            Spacer(Modifier.height(Space.s5))
            val m = s.secondsLeft / 60
            val sec = (s.secondsLeft % 60).toString().padStart(2, '0')
            PasBadge(BadgeUiModel.Countdown(stringResource(R.string.pas_expires_in, "$m:$sec")))
        }
        if (s.offline) {
            Spacer(Modifier.height(Space.s4))
            PasText(TextUiModel.Plain(stringResource(R.string.pas_offline), PasTextStyle.Caption, PasTextTone.Muted, PasTextAlign.Center))
        }
        Spacer(Modifier.height(Space.s7))
        val redirect = p.redirectUrl
        if (redirect != null && p.operator != null && !unconfirmed) {
            PasButton(ButtonUiModel.Primary(stringResource(R.string.pas_open_operator, p.operator.displayName)), { uri.openUri(redirect) }, Modifier.fillMaxWidth())
            Spacer(Modifier.height(Space.s4))
            PasButton(ButtonUiModel.Secondary(stringResource(R.string.pas_check_again)), controller::refreshNow, Modifier.fillMaxWidth())
        } else {
            PasButton(ButtonUiModel.Secondary(stringResource(R.string.pas_check_again)), controller::refreshNow, Modifier.fillMaxWidth())
        }
        Spacer(Modifier.height(Space.s4))
        PasButton(ButtonUiModel.Quiet(stringResource(if (unconfirmed) R.string.pas_close else R.string.pas_cancel)), onCancel)
    }
}

@Composable
private fun DoneStep(controller: PaymentSheetController, p: Payment, onResult: (PaymentResult) -> Unit) {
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
    val crossing = when (p.status) {
        PaymentStatus.Succeeded -> PasCrossingState.Joined
        PaymentStatus.Expired -> PasCrossingState.Faded
        else -> PasCrossingState.Parted
    }
    val result = when (p.status) {
        PaymentStatus.Succeeded -> PaymentResult.Succeeded(p)
        PaymentStatus.Expired -> PaymentResult.Expired(p)
        else -> PaymentResult.Failed(p)
    }
    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
        PasCrossing(CrossingUiModel.Status(crossing, stringResource(title)))
        Spacer(Modifier.height(Space.s6))
        PasText(TextUiModel.Plain(stringResource(title), PasTextStyle.Title, align = PasTextAlign.Center, announce = PasTextAnnounce.Assertive))
        Spacer(Modifier.height(Space.s4))
        PasText(TextUiModel.Plain(detail, tone = PasTextTone.Muted, align = PasTextAlign.Center))
        Spacer(Modifier.height(Space.s6))
        PasSummary(
            SummaryUiModel.Receipt(
                listOfNotNull(
                    p.reference?.let { SummaryRowUiModel(stringResource(R.string.pas_reference), it, PasSummaryValue.Number) },
                    p.operator?.let { SummaryRowUiModel(stringResource(R.string.pas_summary_operator), it.displayName) },
                    p.phone.takeIf { it.isNotBlank() }?.let { SummaryRowUiModel(stringResource(R.string.pas_summary_number), it, PasSummaryValue.Number) },
                ),
            ),
        )
        Spacer(Modifier.height(Space.s7))
        if (ok) {
            PasButton(ButtonUiModel.Primary(stringResource(R.string.pas_close)), { onResult(result) }, Modifier.fillMaxWidth())
        } else {
            PasButton(ButtonUiModel.Primary(stringResource(R.string.pas_retry)), controller::retry, Modifier.fillMaxWidth())
            Spacer(Modifier.height(Space.s4))
            PasButton(ButtonUiModel.Secondary(stringResource(R.string.pas_close)), { onResult(result) }, Modifier.fillMaxWidth())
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
