package co.nativia.passerelle.ui.components.button.variants

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import co.nativia.passerelle.ui.PasserelleTheme
import co.nativia.passerelle.ui.Shapes
import co.nativia.passerelle.ui.Space
import co.nativia.passerelle.ui.components.button.models.ButtonUiModel
import co.nativia.passerelle.ui.components.button.primitives.ButtonPrimitive
import co.nativia.passerelle.ui.tokens.PasAlpha
import co.nativia.passerelle.ui.tokens.PasSize

/** The minor corner is top left. */
@Composable
internal fun ButtonPrimary(model: ButtonUiModel.Primary, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val c = PasserelleTheme.colors
    ButtonFilled(model, c.primary, c.onPrimary, Shapes.button, onClick, modifier)
}

/** The mirror of the primary: the minor corner is bottom right. */
@Composable
internal fun ButtonSecondary(model: ButtonUiModel.Secondary, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val c = PasserelleTheme.colors
    ButtonFilled(model, c.secondary, c.onSecondary, Shapes.buttonSecondary, onClick, modifier)
}

@Composable
internal fun ButtonQuiet(model: ButtonUiModel.Quiet, onClick: () -> Unit, modifier: Modifier = Modifier) {
    ButtonPrimitive(
        label = model.label,
        style = PasserelleTheme.type.button.copy(color = PasserelleTheme.colors.textMuted),
        background = null,
        shape = Shapes.buttonSecondary,
        minHeight = Dp.Unspecified,
        padding = PaddingValues(Space.s4),
        enabled = model.enabled,
        disabledAlpha = PasAlpha.disabled,
        onClick = onClick,
        modifier = modifier,
    )
}

@Composable
private fun ButtonFilled(model: ButtonUiModel, background: Color, content: Color, shape: Shape, onClick: () -> Unit, modifier: Modifier) {
    ButtonPrimitive(
        label = model.label,
        style = PasserelleTheme.type.button.copy(color = content, textAlign = TextAlign.Center),
        background = background,
        shape = shape,
        minHeight = PasSize.control,
        padding = PaddingValues(horizontal = Space.s6),
        enabled = model.enabled,
        disabledAlpha = PasAlpha.disabled,
        onClick = onClick,
        modifier = modifier,
    )
}
