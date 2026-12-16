package co.nativia.passerelle.ui.components.operatormark

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.PreviewLightDark
import androidx.compose.ui.unit.Dp
import co.nativia.passerelle.ui.Space
import co.nativia.passerelle.ui.components.operatormark.models.OperatorMarkUiModel
import co.nativia.passerelle.ui.components.operatormark.models.PasOperatorBrand
import co.nativia.passerelle.ui.components.operatormark.variants.OperatorMarkLogo
import co.nativia.passerelle.ui.components.operatormark.variants.OperatorMarkNeutral
import co.nativia.passerelle.ui.foundation.PasPreview
import co.nativia.passerelle.ui.tokens.PasSize

/** The mark of a mobile money operator. It is decorative: the operator's name is beside it. */
@Composable
internal fun PasOperatorMark(model: OperatorMarkUiModel, modifier: Modifier = Modifier, size: Dp = PasSize.logo) {
    when (model) {
        is OperatorMarkUiModel.Logo -> OperatorMarkLogo(model, size, modifier)
        is OperatorMarkUiModel.Neutral -> OperatorMarkNeutral(model, size, modifier)
    }
}

@PreviewLightDark
@Composable
private fun PasOperatorMarkPreview() = PasPreview {
    Row(horizontalArrangement = Arrangement.spacedBy(Space.s4)) { for (brand in PasOperatorBrand.entries) PasOperatorMark(OperatorMarkUiModel.Logo(brand)) }
    Row(horizontalArrangement = Arrangement.spacedBy(Space.s4)) { for (brand in PasOperatorBrand.entries) PasOperatorMark(OperatorMarkUiModel.Neutral(brand)) }
}
