package co.nativia.passerelle.ui.components.operatorchoice.models

import androidx.compose.runtime.Immutable
import co.nativia.passerelle.ui.components.operatormark.models.PasOperatorBrand

/** One operator the customer can pick. */
@Immutable
internal data class OperatorOptionUiModel(val label: String, val brand: PasOperatorBrand)

/** The operators, two per row; the chosen one carries a cobalt ring. */
@Immutable
internal sealed interface OperatorChoiceUiModel {
    data class Grid(val options: List<OperatorOptionUiModel>, val selectedIndex: Int? = null) : OperatorChoiceUiModel
}
