package co.nativia.passerelle.ui.components.amount

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.PreviewLightDark
import co.nativia.passerelle.ui.components.amount.models.AmountUiModel
import co.nativia.passerelle.ui.components.amount.variants.AmountDisplay
import co.nativia.passerelle.ui.foundation.PasPreview

/** "15 000 FCFA": the figures in Martian Mono, the unit smaller and muted. */
@Composable
internal fun PasAmount(model: AmountUiModel, modifier: Modifier = Modifier) {
    when (model) {
        is AmountUiModel.Display -> AmountDisplay(model, modifier)
    }
}

@PreviewLightDark
@Composable
private fun PasAmountPreview() = PasPreview {
    PasAmount(AmountUiModel.Display("15\u202F000", "FCFA", "15 000 FCFA"))
}
