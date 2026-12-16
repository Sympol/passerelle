package co.nativia.passerelle.ui.components.phonefield

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.PreviewLightDark
import co.nativia.passerelle.ui.components.phonefield.models.PhoneFieldUiModel
import co.nativia.passerelle.ui.components.phonefield.variants.PhoneFieldNational
import co.nativia.passerelle.ui.foundation.PasPreview

/**
 * The phone number field: the calling code sits inside the well, on the same 21dp inset as the
 * value, and the digits are grouped the way people read them ("6 70 00 00 00").
 */
@Composable
internal fun PasPhoneField(model: PhoneFieldUiModel, onValueChange: (String) -> Unit, onDone: () -> Unit, modifier: Modifier = Modifier) {
    when (model) {
        is PhoneFieldUiModel.National -> PhoneFieldNational(model, onValueChange, onDone, modifier)
    }
}

@PreviewLightDark
@Composable
private fun PasPhoneFieldPreview() = PasPreview {
    val empty = PhoneFieldUiModel.National("Numéro mobile money", "+237", "", listOf(1, 2, 2, 2, 2), "Numéro mobile money, +237", hint = "Le numéro qui recevra la demande")
    PasPhoneField(empty, {}, {})
    PasPhoneField(empty.copy(digits = "670000000"), {}, {})
    PasPhoneField(empty.copy(digits = "670000000", error = "Ce numéro n'est pas valide."), {}, {})
}
