package co.nativia.passerelle.ui.components.badge

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.PreviewLightDark
import co.nativia.passerelle.ui.components.badge.models.BadgeUiModel
import co.nativia.passerelle.ui.components.badge.variants.BadgeCountdown
import co.nativia.passerelle.ui.foundation.PasPreview

/** A short status in a tinted badge, e.g. "Expire dans 3:57". */
@Composable
internal fun PasBadge(model: BadgeUiModel, modifier: Modifier = Modifier) {
    when (model) {
        is BadgeUiModel.Countdown -> BadgeCountdown(model, modifier)
    }
}

@PreviewLightDark
@Composable
private fun PasBadgePreview() = PasPreview { PasBadge(BadgeUiModel.Countdown("Expire dans 3:57")) }
