package co.nativia.passerelle.ui.components.badge.variants

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import co.nativia.passerelle.ui.PasserelleTheme
import co.nativia.passerelle.ui.Shapes
import co.nativia.passerelle.ui.Space
import co.nativia.passerelle.ui.components.badge.models.BadgeUiModel
import co.nativia.passerelle.ui.components.badge.primitives.BadgePrimitive

@Composable
internal fun BadgeCountdown(model: BadgeUiModel.Countdown, modifier: Modifier = Modifier) {
    val c = PasserelleTheme.colors
    BadgePrimitive(
        text = model.text,
        style = PasserelleTheme.type.mono.copy(color = c.pending),
        background = c.pendingSurface,
        shape = Shapes.badge,
        padding = PaddingValues(horizontal = Space.s5, vertical = Space.s3),
        modifier = modifier,
    )
}
