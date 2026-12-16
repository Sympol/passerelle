package co.nativia.passerelle.ui.components.badge.models

import androidx.compose.runtime.Immutable

/** A short status in a tinted badge. */
@Immutable
internal sealed interface BadgeUiModel {
    /** The time left, in the colours of a pending payment. */
    data class Countdown(val text: String) : BadgeUiModel
}
