package co.nativia.passerelle.ui.components.button

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.PreviewLightDark
import co.nativia.passerelle.ui.components.button.models.ButtonUiModel
import co.nativia.passerelle.ui.components.button.variants.ButtonPrimary
import co.nativia.passerelle.ui.components.button.variants.ButtonQuiet
import co.nativia.passerelle.ui.components.button.variants.ButtonSecondary
import co.nativia.passerelle.ui.foundation.PasPreview

/** The system's button. [onClick] fires only while the model is enabled. */
@Composable
internal fun PasButton(model: ButtonUiModel, onClick: () -> Unit, modifier: Modifier = Modifier) {
    when (model) {
        is ButtonUiModel.Primary -> ButtonPrimary(model, onClick, modifier)
        is ButtonUiModel.Secondary -> ButtonSecondary(model, onClick, modifier)
        is ButtonUiModel.Quiet -> ButtonQuiet(model, onClick, modifier)
    }
}

@PreviewLightDark
@Composable
private fun PasButtonPreview() = PasPreview {
    PasButton(ButtonUiModel.Primary("Payer 15 000 FCFA"), {})
    PasButton(ButtonUiModel.Primary("Payer 15 000 FCFA", enabled = false), {})
    PasButton(ButtonUiModel.Secondary("Annuler"), {})
    PasButton(ButtonUiModel.Quiet("Fermer"), {})
}
