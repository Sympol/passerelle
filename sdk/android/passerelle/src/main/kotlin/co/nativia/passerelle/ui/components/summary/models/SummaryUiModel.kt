package co.nativia.passerelle.ui.components.summary.models

import androidx.compose.runtime.Immutable

/** How a value reads: a word in bold, or a number in mono. */
internal enum class PasSummaryValue { Strong, Number }

@Immutable
internal data class SummaryRowUiModel(val label: String, val value: String, val style: PasSummaryValue = PasSummaryValue.Strong)

/** A short receipt: rows of label and value between two hairlines. */
@Immutable
internal sealed interface SummaryUiModel {
    data class Receipt(val rows: List<SummaryRowUiModel>) : SummaryUiModel
}
