package co.nativia.passerelle.ui.components.amount.variants

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import co.nativia.passerelle.ui.PasserelleTheme
import co.nativia.passerelle.ui.Space
import co.nativia.passerelle.ui.components.amount.models.AmountUiModel
import co.nativia.passerelle.ui.components.amount.primitives.AmountPrimitive
import co.nativia.passerelle.ui.tokens.PasSize

@Composable
internal fun AmountDisplay(model: AmountUiModel.Display, modifier: Modifier = Modifier) {
    val c = PasserelleTheme.colors
    val type = PasserelleTheme.type
    AmountPrimitive(
        figures = model.figures,
        unit = model.unit,
        contentDescription = model.contentDescription,
        figuresStyle = type.amount.copy(color = c.text),
        unitStyle = type.lead.copy(color = c.textMuted, fontWeight = FontWeight.Medium),
        gap = Space.s4,
        unitLift = PasSize.unitGap,
        modifier = modifier,
    )
}
