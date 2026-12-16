package co.nativia.passerelle.ui.components.button.models

import androidx.compose.runtime.Immutable

/** A button. Primary: the one main action. Secondary: its mirror. Quiet: text only, for a way out. */
@Immutable
internal sealed interface ButtonUiModel {
    val label: String
    val enabled: Boolean

    data class Primary(override val label: String, override val enabled: Boolean = true) : ButtonUiModel
    data class Secondary(override val label: String, override val enabled: Boolean = true) : ButtonUiModel
    data class Quiet(override val label: String, override val enabled: Boolean = true) : ButtonUiModel
}
