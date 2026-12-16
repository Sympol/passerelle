package co.nativia.passerelle.ui.components.operatorchoice.variants

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import co.nativia.passerelle.ui.PasserelleTheme
import co.nativia.passerelle.ui.Shapes
import co.nativia.passerelle.ui.Space
import co.nativia.passerelle.ui.components.operatorchoice.models.OperatorChoiceUiModel
import co.nativia.passerelle.ui.components.operatorchoice.primitives.ChoiceTilePrimitive
import co.nativia.passerelle.ui.components.operatorchoice.primitives.PairsPrimitive
import co.nativia.passerelle.ui.components.operatormark.PasOperatorMark
import co.nativia.passerelle.ui.components.operatormark.models.OperatorMarkUiModel
import co.nativia.passerelle.ui.components.operatormark.models.PasMarkGround
import co.nativia.passerelle.ui.tokens.PasSize

@Composable
internal fun OperatorChoiceGrid(model: OperatorChoiceUiModel.Grid, onOptionSelected: (Int) -> Unit, mark: (@Composable (Int) -> Unit)?, modifier: Modifier = Modifier) {
    val c = PasserelleTheme.colors
    val style = PasserelleTheme.type.field.copy(color = c.text)
    PairsPrimitive(count = model.options.size, gap = Space.s4, modifier = modifier) { index, cell ->
        val option = model.options[index]
        val on = index == model.selectedIndex
        ChoiceTilePrimitive(
            label = option.label,
            style = style.copy(fontWeight = if (on) FontWeight.SemiBold else FontWeight.Medium),
            selected = on,
            background = if (on) c.surface else c.well,
            ring = if (on) c.focus else null,
            ringWidth = PasSize.ringFocus,
            shape = Shapes.input,
            minHeight = PasSize.control,
            inset = Space.s5,
            gap = Space.s4,
            onClick = { onOptionSelected(index) },
            modifier = cell,
        ) {
            if (mark != null) {
                mark(index)
            } else {
                PasOperatorMark(OperatorMarkUiModel.Neutral(option.brand, if (on) PasMarkGround.Well else PasMarkGround.Surface))
            }
        }
    }
}
