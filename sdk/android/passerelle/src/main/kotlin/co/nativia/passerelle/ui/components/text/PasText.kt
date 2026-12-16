package co.nativia.passerelle.ui.components.text

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.PreviewLightDark
import co.nativia.passerelle.ui.components.text.models.PasTextStyle
import co.nativia.passerelle.ui.components.text.models.PasTextTone
import co.nativia.passerelle.ui.components.text.models.TextUiModel
import co.nativia.passerelle.ui.components.text.variants.TextPlain
import co.nativia.passerelle.ui.foundation.PasPreview

/** Every line of text of the sheet. */
@Composable
internal fun PasText(model: TextUiModel, modifier: Modifier = Modifier) {
    when (model) {
        is TextUiModel.Plain -> TextPlain(model, modifier)
    }
}

@PreviewLightDark
@Composable
private fun PasTextPreview() = PasPreview {
    PasText(TextUiModel.Plain("Validez sur votre téléphone", PasTextStyle.Title))
    PasText(TextUiModel.Plain("Boutique Akwa", PasTextStyle.LeadStrong))
    PasText(TextUiModel.Plain("Composez *126#", tone = PasTextTone.Muted))
    PasText(TextUiModel.Plain("Paiement à", PasTextStyle.Caption, PasTextTone.Muted))
}
