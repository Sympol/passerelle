package co.nativia.passerelle.ui.components.summary

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.PreviewLightDark
import co.nativia.passerelle.ui.components.summary.models.PasSummaryValue
import co.nativia.passerelle.ui.components.summary.models.SummaryRowUiModel
import co.nativia.passerelle.ui.components.summary.models.SummaryUiModel
import co.nativia.passerelle.ui.components.summary.variants.SummaryReceipt
import co.nativia.passerelle.ui.foundation.PasPreview

/** What was paid, to whom and how: muted labels left, values right. */
@Composable
internal fun PasSummary(model: SummaryUiModel, modifier: Modifier = Modifier) {
    when (model) {
        is SummaryUiModel.Receipt -> SummaryReceipt(model, modifier)
    }
}

@PreviewLightDark
@Composable
private fun PasSummaryPreview() = PasPreview {
    PasSummary(SummaryUiModel.Receipt(listOf(SummaryRowUiModel("Référence", "CMD-1042", PasSummaryValue.Number), SummaryRowUiModel("Par", "MTN MoMo"))))
}
