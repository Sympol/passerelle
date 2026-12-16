package co.nativia.passerelle.ui.components.amount.primitives

import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Dp

private const val GROUP_GAP_EM = 0.3f

@Composable
internal fun AmountPrimitive(
    figures: String,
    unit: String,
    contentDescription: String,
    figuresStyle: TextStyle,
    unitStyle: TextStyle,
    gap: Dp,
    unitLift: Dp,
    modifier: Modifier = Modifier,
) {
    Row(modifier.semantics(mergeDescendants = true) { this.contentDescription = contentDescription }, verticalAlignment = Alignment.Bottom) {
        // Martian Mono has no narrow no-break space: the gap between digit groups is laid out
        // here, the same 0.3 em as on Flutter and iOS, instead of a fallback font's glyph.
        figures.split('\u202F').forEachIndexed { i, group ->
            if (i > 0) Spacer(Modifier.width(with(LocalDensity.current) { (figuresStyle.fontSize * GROUP_GAP_EM).toDp() }))
            BasicText(group, style = figuresStyle)
        }
        Spacer(Modifier.width(gap))
        BasicText(unit, Modifier.padding(bottom = unitLift), unitStyle)
    }
}
