package co.nativia.passerelle.ui.foundation

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope

/** The golden rectangle of the symbol: 100 x 61.8. */
internal const val RIVES_RATIO = 100f / 61.8f

/**
 * Les deux rives, the Passerelle symbol: two quarter discs of radius 1/phi and 1/phi squared on a
 * golden rectangle, touching at one point, the moment of the payment.
 */
internal fun DrawScope.drawRives(major: Color, minor: Color, minorShift: Float = 0f) {
    val u = size.width / 100f
    val base = 61.8f * u
    // Major bank: centre bottom left, radius 61.8, the quarter facing up and right.
    drawArc(major, startAngle = 270f, sweepAngle = 90f, useCenter = true, topLeft = Offset(-61.8f * u, base - 61.8f * u), size = Size(123.6f * u, 123.6f * u))
    // Minor bank: centre bottom right, radius 38.2, the quarter facing up and left.
    val cx = (100f + minorShift * 8f) * u
    drawArc(minor, startAngle = 180f, sweepAngle = 90f, useCenter = true, topLeft = Offset(cx - 38.2f * u, base - 38.2f * u), size = Size(76.4f * u, 76.4f * u))
}
