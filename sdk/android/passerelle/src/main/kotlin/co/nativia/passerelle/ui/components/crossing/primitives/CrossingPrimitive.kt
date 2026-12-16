package co.nativia.passerelle.ui.components.crossing.primitives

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
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import co.nativia.passerelle.ui.foundation.RIVES_RATIO
import co.nativia.passerelle.ui.foundation.drawRives

/** [change] and [breathe] are in milliseconds; [shift] from 0 to 1 moves the minor bank away. */
@Composable
internal fun CrossingPrimitive(
    major: Color,
    minor: Color,
    shift: Float,
    breathing: Boolean,
    breatheLow: Float,
    width: Dp,
    change: Int,
    breathe: Int,
    contentDescription: String,
    modifier: Modifier = Modifier,
) {
    val majorNow by animateColorAsState(major, tween(change, easing = FastOutSlowInEasing), label = "major")
    val minorNow by animateColorAsState(minor, tween(change, easing = FastOutSlowInEasing), label = "minor")
    val shiftNow by animateFloatAsState(shift, tween(change, easing = FastOutSlowInEasing), label = "shift")
    val breath = if (breathing) {
        val t = rememberInfiniteTransition(label = "breathe")
        t.animateFloat(1f, breatheLow, infiniteRepeatable(tween(breathe, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "alpha").value
    } else {
        1f
    }
    Canvas(modifier.width(width).aspectRatio(RIVES_RATIO).semantics { this.contentDescription = contentDescription }) {
        drawRives(majorNow, minorNow.copy(alpha = minorNow.alpha * breath), shiftNow)
    }
}
