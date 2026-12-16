package co.nativia.passerelle.ui.components.label

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.PreviewLightDark
import co.nativia.passerelle.ui.components.label.models.LabelUiModel
import co.nativia.passerelle.ui.components.label.models.PasFieldState
import co.nativia.passerelle.ui.components.label.variants.LabelField
import co.nativia.passerelle.ui.foundation.PasPreview

/** The label of a field: it takes the colour of the field's state. */
@Composable
internal fun PasLabel(model: LabelUiModel, modifier: Modifier = Modifier) {
    when (model) {
        is LabelUiModel.Field -> LabelField(model, modifier)
    }
}

@PreviewLightDark
@Composable
private fun PasLabelPreview() = PasPreview {
    for (state in PasFieldState.entries) PasLabel(LabelUiModel.Field("Numéro mobile money", state))
}
