package co.nativia.passerelle.ui.components.operatormark.primitives

import androidx.annotation.DrawableRes
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.Dp
import co.nativia.passerelle.ui.foundation.RIVES_RATIO
import co.nativia.passerelle.ui.foundation.drawRives

@Composable
internal fun LogoPrimitive(@DrawableRes logo: Int, size: Dp, shape: Shape, edge: Color?, edgeWidth: Dp, modifier: Modifier = Modifier) {
    Image(
        painterResource(logo),
        contentDescription = null,
        modifier = modifier.size(size).clip(shape).then(if (edge != null) Modifier.border(edgeWidth, edge, shape) else Modifier),
    )
}

/** The Passerelle symbol in one colour, centred in a tile. */
@Composable
internal fun RivesPrimitive(color: Color, ground: Color?, size: Dp, symbolWidth: Dp, shape: Shape, modifier: Modifier = Modifier) {
    Box(
        modifier.size(size).clip(shape).then(if (ground != null) Modifier.background(ground) else Modifier),
        contentAlignment = Alignment.Center,
    ) {
        Canvas(Modifier.width(symbolWidth).aspectRatio(RIVES_RATIO)) { drawRives(color, color) }
    }
}
