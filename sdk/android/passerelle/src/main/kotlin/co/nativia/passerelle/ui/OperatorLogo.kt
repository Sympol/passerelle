package co.nativia.passerelle.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.ProvidableCompositionLocal
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import co.nativia.passerelle.Operator
import co.nativia.passerelle.ui.components.operatormark.PasOperatorMark
import co.nativia.passerelle.ui.components.operatormark.models.OperatorMarkUiModel
import co.nativia.passerelle.ui.components.operatormark.models.PasOperatorBrand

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
    PasOperatorMark(OperatorMarkUiModel.Logo(operator.brand), modifier, size)
}

/** Passerelle's own mark tinted with the operator colour. */
@Composable
public fun NeutralOperatorMark(operator: Operator, size: Dp = 34.dp, modifier: Modifier = Modifier) {
    PasOperatorMark(OperatorMarkUiModel.Neutral(operator.brand), modifier, size)
}

internal val Operator.brand: PasOperatorBrand
    get() = when (this) {
        Operator.MtnMomo -> PasOperatorBrand.MtnMomo
        Operator.OrangeMoney -> PasOperatorBrand.OrangeMoney
        Operator.Wave -> PasOperatorBrand.Wave
        Operator.Mpesa -> PasOperatorBrand.Mpesa
        Operator.AirtelMoney -> PasOperatorBrand.AirtelMoney
        Operator.MoovMoney -> PasOperatorBrand.MoovMoney
    }
