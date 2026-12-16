package co.nativia.passerelle.ui.components.operatormark.variants

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.unit.Dp
import co.nativia.passerelle.R
import co.nativia.passerelle.ui.PasserelleTheme
import co.nativia.passerelle.ui.Shapes
import co.nativia.passerelle.ui.components.operatormark.models.OperatorMarkUiModel
import co.nativia.passerelle.ui.components.operatormark.models.PasMarkGround
import co.nativia.passerelle.ui.components.operatormark.models.PasOperatorBrand
import co.nativia.passerelle.ui.components.operatormark.primitives.LogoPrimitive
import co.nativia.passerelle.ui.components.operatormark.primitives.RivesPrimitive
import co.nativia.passerelle.ui.tokens.PasOperatorColors
import co.nativia.passerelle.ui.tokens.PasSize

@Composable
internal fun OperatorMarkLogo(model: OperatorMarkUiModel.Logo, size: Dp, modifier: Modifier = Modifier) {
    val logo = when (model.brand) {
        PasOperatorBrand.MtnMomo -> R.drawable.pas_logo_mtn_momo
        PasOperatorBrand.OrangeMoney -> R.drawable.pas_logo_orange_money
        PasOperatorBrand.Wave -> R.drawable.pas_logo_wave
        PasOperatorBrand.Mpesa -> R.drawable.pas_logo_mpesa
        PasOperatorBrand.AirtelMoney -> R.drawable.pas_logo_airtel_money
        PasOperatorBrand.MoovMoney -> null
    }
    if (logo == null) {
        OperatorMarkNeutral(OperatorMarkUiModel.Neutral(model.brand), size, modifier)
        return
    }
    LogoPrimitive(
        logo = logo,
        size = size,
        // Orange's logo is a square by rule and Wave's icon carries its own corners:
        // only the others take our badge shape.
        shape = if (model.brand == PasOperatorBrand.OrangeMoney || model.brand == PasOperatorBrand.Wave) RectangleShape else Shapes.badge,
        // M-Pesa's tile is white: a hairline draws its edge.
        edge = if (model.brand == PasOperatorBrand.Mpesa) PasserelleTheme.colors.line else null,
        edgeWidth = PasSize.divider,
        modifier = modifier,
    )
}

@Composable
internal fun OperatorMarkNeutral(model: OperatorMarkUiModel.Neutral, size: Dp, modifier: Modifier = Modifier) {
    val c = PasserelleTheme.colors
    RivesPrimitive(
        color = when (model.brand) {
            PasOperatorBrand.MtnMomo -> PasOperatorColors.mtnMomo
            PasOperatorBrand.OrangeMoney -> PasOperatorColors.orangeMoney
            PasOperatorBrand.Wave -> PasOperatorColors.wave
            PasOperatorBrand.Mpesa -> PasOperatorColors.mpesa
            PasOperatorBrand.AirtelMoney -> PasOperatorColors.airtelMoney
            PasOperatorBrand.MoovMoney -> PasOperatorColors.moovMoney
        },
        ground = when (model.ground) {
            PasMarkGround.None -> null
            PasMarkGround.Surface -> c.surface
            PasMarkGround.Well -> c.well
        },
        size = size,
        symbolWidth = size * 0.62f,
        shape = Shapes.badge,
        modifier = modifier,
    )
}
