package co.nativia.passerelle.ui.components.operatorchoice

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.PreviewLightDark
import co.nativia.passerelle.ui.components.operatorchoice.models.OperatorChoiceUiModel
import co.nativia.passerelle.ui.components.operatorchoice.models.OperatorOptionUiModel
import co.nativia.passerelle.ui.components.operatorchoice.variants.OperatorChoiceGrid
import co.nativia.passerelle.ui.components.operatormark.PasOperatorMark
import co.nativia.passerelle.ui.components.operatormark.models.OperatorMarkUiModel
import co.nativia.passerelle.ui.components.operatormark.models.PasOperatorBrand
import co.nativia.passerelle.ui.foundation.PasPreview

/**
 * The operators to pay with. [onOptionSelected] receives the tapped index. [mark] draws the mark
 * of the option at an index; without it, each option shows its neutral mark.
 */
@Composable
internal fun PasOperatorChoice(
    model: OperatorChoiceUiModel,
    onOptionSelected: (Int) -> Unit,
    modifier: Modifier = Modifier,
    mark: (@Composable (Int) -> Unit)? = null,
) {
    when (model) {
        is OperatorChoiceUiModel.Grid -> OperatorChoiceGrid(model, onOptionSelected, mark, modifier)
    }
}

@PreviewLightDark
@Composable
private fun PasOperatorChoicePreview() = PasPreview {
    val options = listOf(
        OperatorOptionUiModel("MTN MoMo", PasOperatorBrand.MtnMomo),
        OperatorOptionUiModel("Orange Money", PasOperatorBrand.OrangeMoney),
        OperatorOptionUiModel("Wave", PasOperatorBrand.Wave),
    )
    PasOperatorChoice(OperatorChoiceUiModel.Grid(options, selectedIndex = 0), {}) { PasOperatorMark(OperatorMarkUiModel.Logo(options[it].brand)) }
    PasOperatorChoice(OperatorChoiceUiModel.Grid(options, selectedIndex = 2), {})
}
