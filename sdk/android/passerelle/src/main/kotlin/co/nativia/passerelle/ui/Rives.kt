package co.nativia.passerelle.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import co.nativia.passerelle.PaymentStatus

/** The golden rectangle of the symbol: 100 x 61.8. */
internal const val RIVES_RATIO = 100f / 61.8f

/**
 * Les deux rives, the Passerelle symbol: two quarter discs of radius 1/phi and 1/phi squared on a
 * golden rectangle, touching at one point, the moment of the payment.
 */
internal fun DrawScope.drawRives(major: Color, minor: Color, minorShift: Float = 0f) {
    val u = size.width / 100f
    val base = 61.8f * u
    // Major bank: centre bottom left, radius 61.8, the quarter facing up and right.
    drawArc(major, startAngle = 270f, sweepAngle = 90f, useCenter = true, topLeft = Offset(-61.8f * u, base - 61.8f * u), size = Size(123.6f * u, 123.6f * u))
    // Minor bank: centre bottom right, radius 38.2, the quarter facing up and left.
    val cx = (100f + minorShift * 8f) * u
    drawArc(minor, startAngle = 180f, sweepAngle = 90f, useCenter = true, topLeft = Offset(cx - 38.2f * u, base - 38.2f * u), size = Size(76.4f * u, 76.4f * u))
}

/** The symbol alone, e.g. in an operator colour. */
@Composable
internal fun RivesMark(color: Color, modifier: Modifier = Modifier) {
    Canvas(modifier.aspectRatio(RIVES_RATIO)) { drawRives(color, color) }
}

/**
 * The symbol as a status. Pending: the merchant's bank breathes while the customer decides.
 * Succeeded: both banks turn green, in the one 890ms motion of the system.
 * Failed: they part, in red. Expired: they fade.
 */
@Composable
internal fun Crossing(status: PaymentStatus?, description: String, modifier: Modifier = Modifier) {
    val c = PasserelleTheme.colors
    val target = when (status) {
        PaymentStatus.Succeeded -> c.success
        PaymentStatus.Failed -> c.danger
        PaymentStatus.Expired -> c.lineStrong
        else -> c.pending
    }
    val major by animateColorAsState(target, tween(890, easing = FastOutSlowInEasing), label = "major")
    // Pending and unconfirmed are both waiting: the same faded, breathing minor bank as Flutter and iOS.
    val waiting = status == null || status == PaymentStatus.Pending || status == PaymentStatus.Unconfirmed
    val minorTarget = if (waiting) c.pending.copy(alpha = 0.38f) else target.copy(alpha = if (status == PaymentStatus.Failed) 0.5f else 1f)
    val minor by animateColorAsState(minorTarget, tween(890, easing = FastOutSlowInEasing), label = "minor")
    val shift by animateFloatAsState(if (status == PaymentStatus.Failed) 1f else 0f, tween(890, easing = FastOutSlowInEasing), label = "shift")
    val breathe = if (status == PaymentStatus.Pending || status == PaymentStatus.Unconfirmed) {
        val t = rememberInfiniteTransition(label = "breathe")
        t.animateFloat(1f, 0.55f, infiniteRepeatable(tween(1440, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "alpha").value
    } else {
        1f
    }
    Canvas(modifier.aspectRatio(RIVES_RATIO).semantics { contentDescription = description }) {
        drawRives(major, minor.copy(alpha = minor.alpha * breathe), shift)
    }
}
