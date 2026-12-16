package co.nativia.passerelle.ui.components.label.models

import androidx.compose.runtime.Immutable

/** A field's state, which colours its label and its well. */
internal enum class PasFieldState { Idle, Focused, Error }

/** The short label above a field or a group of choices. */
@Immutable
internal sealed interface LabelUiModel {
    data class Field(val text: String, val state: PasFieldState = PasFieldState.Idle) : LabelUiModel
}
