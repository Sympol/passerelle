package co.nativia.passerelle.ui.components.crossing.models

import androidx.compose.runtime.Immutable

/**
 * Where the crossing stands. Waiting: the minor bank breathes while the customer decides.
 * Joined: both banks turn green. Parted: red, the banks apart. Faded: grey.
 */
internal enum class PasCrossingState { Waiting, Joined, Parted, Faded }

/** The Passerelle symbol as a status. */
@Immutable
internal sealed interface CrossingUiModel {
    data class Status(val state: PasCrossingState, val contentDescription: String) : CrossingUiModel
}
