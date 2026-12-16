package co.nativia.passerelle.ui.components.label.variants

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import co.nativia.passerelle.ui.PasserelleTheme
import co.nativia.passerelle.ui.Space
import co.nativia.passerelle.ui.components.label.models.LabelUiModel
import co.nativia.passerelle.ui.components.label.models.PasFieldState
import co.nativia.passerelle.ui.components.label.primitives.LabelPrimitive
import co.nativia.passerelle.ui.tokens.PasDuration
import co.nativia.passerelle.ui.tokens.PasEasing

@Composable
internal fun LabelField(model: LabelUiModel.Field, modifier: Modifier = Modifier) {
    val c = PasserelleTheme.colors
    LabelPrimitive(
        text = model.text,
        style = PasserelleTheme.type.label,
        color = when (model.state) {
            PasFieldState.Idle -> c.text
            PasFieldState.Focused -> c.focus
            PasFieldState.Error -> c.danger
        },
        gap = Space.s4,
        duration = PasDuration.fast,
        easing = PasEasing.out,
        modifier = modifier,
    )
}
