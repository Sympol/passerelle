package co.nativia.passerelle.ui.components.phonefield.models

import androidx.compose.runtime.Immutable

/** A phone number field with its calling code inside the well. */
@Immutable
internal sealed interface PhoneFieldUiModel {
    /**
     * [groups] spaces the digits while typing: [1, 2, 2, 2, 2] shows "6 70 00 00 00".
     * [error] replaces the hint, in red, and the field nudges once.
     */
    data class National(
        val label: String,
        val prefix: String,
        val digits: String,
        val groups: List<Int>,
        val contentDescription: String,
        val hint: String? = null,
        val error: String? = null,
    ) : PhoneFieldUiModel
}
