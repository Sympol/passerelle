package co.nativia.passerelle.ui.components.crossing.variants

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import co.nativia.passerelle.ui.PasserelleTheme
import co.nativia.passerelle.ui.components.crossing.models.CrossingUiModel
import co.nativia.passerelle.ui.components.crossing.models.PasCrossingState
import co.nativia.passerelle.ui.components.crossing.primitives.CrossingPrimitive
import co.nativia.passerelle.ui.tokens.PasAlpha
import co.nativia.passerelle.ui.tokens.PasDuration
import co.nativia.passerelle.ui.tokens.PasSize

@Composable
internal fun CrossingStatus(model: CrossingUiModel.Status, modifier: Modifier = Modifier) {
    val c = PasserelleTheme.colors
    val major = when (model.state) {
        PasCrossingState.Waiting -> c.pending
        PasCrossingState.Joined -> c.success
        PasCrossingState.Parted -> c.danger
        PasCrossingState.Faded -> c.lineStrong
    }
    CrossingPrimitive(
        major = major,
        minor = when (model.state) {
            PasCrossingState.Waiting -> major.copy(alpha = PasAlpha.crossingWaiting)
            PasCrossingState.Parted -> major.copy(alpha = PasAlpha.crossingParted)
            PasCrossingState.Joined, PasCrossingState.Faded -> major
        },
        shift = if (model.state == PasCrossingState.Parted) 1f else 0f,
        breathing = model.state == PasCrossingState.Waiting,
        breatheLow = PasAlpha.breatheLow,
        width = PasSize.crossing,
        change = PasDuration.crossing,
        breathe = PasDuration.breathe,
        contentDescription = model.contentDescription,
        modifier = modifier,
    )
}
