package co.nativia.passerelle.ui.foundation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import co.nativia.passerelle.ui.PasserelleTheme
import co.nativia.passerelle.ui.Space

/** The theme and the surface a component sits on, for its previews. */
@Composable
internal fun PasPreview(content: @Composable () -> Unit) {
    PasserelleTheme {
        Column(Modifier.background(PasserelleTheme.colors.surface).padding(Space.s6), verticalArrangement = Arrangement.spacedBy(Space.s4)) { content() }
    }
}
