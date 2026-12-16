package co.nativia.passerelle.ui.components.crossing

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.PreviewLightDark
import co.nativia.passerelle.ui.components.crossing.models.CrossingUiModel
import co.nativia.passerelle.ui.components.crossing.models.PasCrossingState
import co.nativia.passerelle.ui.components.crossing.variants.CrossingStatus
import co.nativia.passerelle.ui.foundation.PasPreview

/** The symbol as the status of a payment, in the one 890ms motion of the system. */
@Composable
internal fun PasCrossing(model: CrossingUiModel, modifier: Modifier = Modifier) {
    when (model) {
        is CrossingUiModel.Status -> CrossingStatus(model, modifier)
    }
}

@PreviewLightDark
@Composable
private fun PasCrossingPreview() = PasPreview {
    for (state in PasCrossingState.entries) PasCrossing(CrossingUiModel.Status(state, state.name))
}
