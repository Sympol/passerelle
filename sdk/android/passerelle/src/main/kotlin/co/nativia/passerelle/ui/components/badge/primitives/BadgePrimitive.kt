package co.nativia.passerelle.ui.components.badge.primitives

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.text.TextStyle

@Composable
internal fun BadgePrimitive(text: String, style: TextStyle, background: Color, shape: Shape, padding: PaddingValues, modifier: Modifier = Modifier) {
    Box(modifier.clip(shape).background(background).padding(padding)) { BasicText(text, style = style) }
}
