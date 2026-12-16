package co.nativia.passerelle.ui.components.amount.models

import androidx.compose.runtime.Immutable

/** An amount: the figures already formatted ("15 000"), the unit beside them ("FCFA"). */
@Immutable
internal sealed interface AmountUiModel {
    data class Display(val figures: String, val unit: String, val contentDescription: String) : AmountUiModel
}
