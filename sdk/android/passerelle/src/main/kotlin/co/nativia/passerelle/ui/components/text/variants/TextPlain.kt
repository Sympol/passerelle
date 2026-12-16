package co.nativia.passerelle.ui.components.text.variants

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import co.nativia.passerelle.ui.PasserelleTheme
import co.nativia.passerelle.ui.components.text.models.PasTextAlign
import co.nativia.passerelle.ui.components.text.models.PasTextAnnounce
import co.nativia.passerelle.ui.components.text.models.PasTextStyle
import co.nativia.passerelle.ui.components.text.models.PasTextTone
import co.nativia.passerelle.ui.components.text.models.TextUiModel
import co.nativia.passerelle.ui.components.text.primitives.TextPrimitive

@Composable
internal fun TextPlain(model: TextUiModel.Plain, modifier: Modifier = Modifier) {
    val c = PasserelleTheme.colors
    val type = PasserelleTheme.type
    val style = when (model.style) {
        PasTextStyle.Caption -> type.caption
        PasTextStyle.Body -> type.body
        PasTextStyle.LeadStrong -> type.lead.copy(fontWeight = FontWeight.SemiBold)
        PasTextStyle.Title -> type.title
    }
    val color = when (model.tone) {
        PasTextTone.Normal -> c.text
        PasTextTone.Muted -> c.textMuted
    }
    TextPrimitive(
        text = model.text,
        style = style.copy(color = color, textAlign = if (model.align == PasTextAlign.Center) TextAlign.Center else style.textAlign),
        heading = model.heading,
        live = when (model.announce) {
            PasTextAnnounce.None -> null
            PasTextAnnounce.Polite -> LiveRegionMode.Polite
            PasTextAnnounce.Assertive -> LiveRegionMode.Assertive
        },
        modifier = modifier,
    )
}
