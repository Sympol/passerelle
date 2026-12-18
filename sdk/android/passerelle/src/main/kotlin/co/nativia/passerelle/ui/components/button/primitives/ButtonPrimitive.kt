package co.nativia.passerelle.ui.components.button.primitives

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Dp

@Composable
internal fun ButtonPrimitive(
    label: String,
    style: TextStyle,
    background: Color?,
    shape: Shape,
    minHeight: Dp,
    padding: PaddingValues,
    enabled: Boolean,
    disabledAlpha: Float,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Box(
        modifier
            .heightIn(min = minHeight)
            .clip(shape)
            // Before the background: the whole button fades, shape and label, as on iOS, Flutter and React Native.
            .alpha(if (enabled) 1f else disabledAlpha)
            .then(if (background != null) Modifier.background(background) else Modifier)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .padding(padding),
        contentAlignment = Alignment.Center,
    ) {
        BasicText(label, style = style)
    }
}
