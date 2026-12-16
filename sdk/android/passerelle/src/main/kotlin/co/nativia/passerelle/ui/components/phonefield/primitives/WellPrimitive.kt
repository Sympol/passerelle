package co.nativia.passerelle.ui.components.phonefield.primitives

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Easing
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.Dp

internal class WellAppearance(
    val background: Color,
    val ring: Color,
    val ringWidth: Dp,
    val shape: Shape,
    val nudging: Boolean,
    val nudge: Dp,
    /** Milliseconds of one of the four moves of a nudge. */
    val nudgeMove: Int,
    val duration: Int,
    val easing: Easing,
)

/** The soft well of a field, with a ring that grows in and a nudge to the side. */
@Composable
internal fun Modifier.wellPrimitive(well: WellAppearance): Modifier {
    val background by animateColorAsState(well.background, tween(well.duration, easing = well.easing), label = "background")
    val ring by animateColorAsState(well.ring, tween(well.duration, easing = well.easing), label = "ring")
    val width by animateDpAsState(well.ringWidth, tween(well.duration, easing = well.easing), label = "width")
    val shift = remember { Animatable(0f) }
    LaunchedEffect(well.nudging) {
        if (well.nudging) {
            val n = well.nudge.value
            for (x in listOf(-n, n, -n / 3, 0f)) shift.animateTo(x, tween(well.nudgeMove, easing = well.easing))
        }
    }
    return this
        .graphicsLayer { translationX = shift.value * density }
        .clip(well.shape)
        .background(background)
        .border(width, ring, well.shape)
}
