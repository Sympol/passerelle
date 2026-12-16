package co.nativia.passerelle.ui.components.phonefield.variants

import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import co.nativia.passerelle.ui.PasserelleTheme
import co.nativia.passerelle.ui.Shapes
import co.nativia.passerelle.ui.Space
import co.nativia.passerelle.ui.components.label.PasLabel
import co.nativia.passerelle.ui.components.label.models.LabelUiModel
import co.nativia.passerelle.ui.components.label.models.PasFieldState
import co.nativia.passerelle.ui.components.phonefield.models.PhoneFieldUiModel
import co.nativia.passerelle.ui.components.phonefield.primitives.PhoneFieldPrimitive
import co.nativia.passerelle.ui.components.phonefield.primitives.WellAppearance
import co.nativia.passerelle.ui.tokens.PasDuration
import co.nativia.passerelle.ui.tokens.PasEasing
import co.nativia.passerelle.ui.tokens.PasSize

/**
 * A soft well with the minor corner bottom left. On focus it turns to the surface colour and a
 * cobalt ring grows in; on error the ring is red and the field nudges once.
 * Compose follows the system animation scale, so "remove animations" stills all of it.
 */
@Composable
internal fun PhoneFieldNational(model: PhoneFieldUiModel.National, onValueChange: (String) -> Unit, onDone: () -> Unit, modifier: Modifier = Modifier) {
    val c = PasserelleTheme.colors
    val type = PasserelleTheme.type
    val interaction = remember { MutableInteractionSource() }
    val focused by interaction.collectIsFocusedAsState()
    val state = if (model.error != null) PasFieldState.Error else if (focused) PasFieldState.Focused else PasFieldState.Idle
    val failed = state == PasFieldState.Error
    PhoneFieldPrimitive(
        label = { PasLabel(LabelUiModel.Field(model.label, state)) },
        prefix = model.prefix,
        value = model.digits,
        note = model.error ?: model.hint,
        contentDescription = model.contentDescription,
        error = model.error,
        textStyle = type.field.copy(color = c.text),
        prefixStyle = type.field,
        prefixColor = if (focused || model.digits.isNotEmpty()) c.text else c.textMuted,
        noteStyle = type.caption.copy(color = if (failed) c.danger else c.textMuted, fontWeight = if (failed) FontWeight.Medium else FontWeight.Normal),
        cursor = c.focus,
        well = WellAppearance(
            background = when (state) {
                PasFieldState.Idle -> c.well
                PasFieldState.Focused -> c.surface
                PasFieldState.Error -> c.dangerSurface
            },
            ring = when (state) {
                PasFieldState.Idle -> c.focus.copy(alpha = 0f)
                PasFieldState.Focused -> c.focus
                PasFieldState.Error -> c.danger
            },
            ringWidth = when (state) {
                PasFieldState.Idle -> 0.dp
                PasFieldState.Focused -> PasSize.ringFocus
                PasFieldState.Error -> PasSize.ringError
            },
            shape = Shapes.input,
            nudging = failed,
            nudge = PasSize.nudge,
            // One nudge is four moves, in the time of a step.
            nudgeMove = PasDuration.stepIn / 4,
            duration = PasDuration.fast,
            easing = PasEasing.out,
        ),
        minHeight = PasSize.control,
        inset = Space.s6,
        gap = Space.s4,
        groups = model.groups,
        interaction = interaction,
        onValueChange = onValueChange,
        onDone = onDone,
        modifier = modifier,
    )
}
