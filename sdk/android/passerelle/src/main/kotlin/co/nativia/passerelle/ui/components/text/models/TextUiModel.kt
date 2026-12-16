package co.nativia.passerelle.ui.components.text.models

import androidx.compose.runtime.Immutable

/** The type styles a screen can ask for. LeadStrong is the lead size, one weight up. */
internal enum class PasTextStyle { Caption, Body, LeadStrong, Title }

/** What a text means, resolved to a colour by the theme. */
internal enum class PasTextTone { Normal, Muted }

internal enum class PasTextAlign { Start, Center }

/** How a screen reader announces a change: after what it is saying, or at once. */
internal enum class PasTextAnnounce { None, Polite, Assertive }

/** A line or paragraph of text. */
@Immutable
internal sealed interface TextUiModel {
    data class Plain(
        val text: String,
        val style: PasTextStyle = PasTextStyle.Body,
        val tone: PasTextTone = PasTextTone.Normal,
        val align: PasTextAlign = PasTextAlign.Start,
        val heading: Boolean = false,
        val announce: PasTextAnnounce = PasTextAnnounce.None,
    ) : TextUiModel
}
