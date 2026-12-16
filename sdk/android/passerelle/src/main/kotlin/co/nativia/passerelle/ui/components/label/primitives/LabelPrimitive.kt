package co.nativia.passerelle.ui.components.label.primitives

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Easing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Dp

/** [gap] is the distance to what the label names, under it. */
@Composable
internal fun LabelPrimitive(text: String, style: TextStyle, color: Color, gap: Dp, duration: Int, easing: Easing, modifier: Modifier = Modifier) {
    val animated by animateColorAsState(color, tween(duration, easing = easing), label = "label")
    BasicText(text, modifier.padding(bottom = gap), style.copy(color = animated))
}
