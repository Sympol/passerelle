package co.nativia.passerelle.ui.components.text.primitives

import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle

@Composable
internal fun TextPrimitive(text: String, style: TextStyle, heading: Boolean, live: LiveRegionMode?, modifier: Modifier = Modifier) {
    val role = if (!heading && live == null) {
        Modifier
    } else {
        Modifier.semantics {
            if (heading) heading()
            if (live != null) liveRegion = live
        }
    }
    BasicText(text, modifier.then(role), style)
}
