package co.nativia.passerelle.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ProvidableCompositionLocal
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import co.nativia.passerelle.Operator
import co.nativia.passerelle.R

/**
 * Draws the mark of an operator in the sheet. By default the operators' own logos
 * (trademarks of their owners, see brand/NOTICE.md). Provide `null` to use Passerelle's
 * neutral marks instead, or your own composable.
 */
public val LocalOperatorLogo: ProvidableCompositionLocal<(@Composable (Operator, Dp) -> Unit)?> =
    staticCompositionLocalOf { { op, size -> OperatorLogo(op, size) } }

/** The operator's own logo tile, or a neutral mark for operators without one. */
@Composable
public fun OperatorLogo(operator: Operator, size: Dp = 34.dp, modifier: Modifier = Modifier) {
    val res = when (operator) {
        Operator.MtnMomo -> R.drawable.pas_logo_mtn_momo
        Operator.OrangeMoney -> R.drawable.pas_logo_orange_money
        Operator.Wave -> R.drawable.pas_logo_wave
        Operator.Mpesa -> R.drawable.pas_logo_mpesa
        Operator.AirtelMoney -> R.drawable.pas_logo_airtel_money
        else -> null
    }
    if (res == null) {
        NeutralOperatorMark(operator, size, modifier)
        return
    }
    // Orange's logo is a square by rule and Wave's icon carries its own corners:
    // only the others take our badge shape.
    val shape = when (operator) {
        Operator.OrangeMoney, Operator.Wave -> RectangleShape
        else -> Shapes.badge
    }
    var m = modifier.size(size).clip(shape)
    if (operator == Operator.Mpesa) m = m.border(1.dp, PasserelleTheme.colors.line, shape)
    Image(painterResource(res), contentDescription = null, modifier = m)
}

/** Passerelle's own mark tinted with the operator colour. */
@Composable
public fun NeutralOperatorMark(operator: Operator, size: Dp = 34.dp, modifier: Modifier = Modifier) {
    Box(modifier.size(size).clip(Shapes.badge), contentAlignment = Alignment.Center) {
        RivesMark(Color(operator.color), Modifier.width(size * 0.62f))
    }
}
