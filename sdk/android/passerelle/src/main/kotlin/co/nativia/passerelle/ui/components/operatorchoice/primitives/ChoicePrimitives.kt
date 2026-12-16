package co.nativia.passerelle.ui.components.operatorchoice.primitives

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Dp

/** Cells two per row, of equal width; the last one keeps its half when it is alone. */
@Composable
internal fun PairsPrimitive(count: Int, gap: Dp, modifier: Modifier = Modifier, cell: @Composable (index: Int, modifier: Modifier) -> Unit) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(gap)) {
        for (row in (0 until count).chunked(2)) {
            Row(horizontalArrangement = Arrangement.spacedBy(gap)) {
                for (index in row) cell(index, Modifier.weight(1f))
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}

/** A selectable tile: a leading view, a gap, then the label. */
@Composable
internal fun ChoiceTilePrimitive(
    label: String,
    style: TextStyle,
    selected: Boolean,
    background: Color,
    ring: Color?,
    ringWidth: Dp,
    shape: Shape,
    minHeight: Dp,
    inset: Dp,
    gap: Dp,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    leading: @Composable () -> Unit,
) {
    Row(
        modifier
            .heightIn(min = minHeight)
            .clip(shape)
            .background(background)
            .then(if (ring != null) Modifier.border(ringWidth, ring, shape) else Modifier)
            .selectable(selected, role = Role.RadioButton, onClick = onClick)
            .padding(horizontal = inset),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        leading()
        Spacer(Modifier.width(gap))
        BasicText(label, style = style)
    }
}
