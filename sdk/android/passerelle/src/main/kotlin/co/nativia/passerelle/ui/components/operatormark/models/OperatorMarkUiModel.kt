package co.nativia.passerelle.ui.components.operatormark.models

import androidx.compose.runtime.Immutable

/** The mobile money brands the system can draw. */
internal enum class PasOperatorBrand { MtnMomo, OrangeMoney, Wave, Mpesa, AirtelMoney, MoovMoney }

/** What a neutral mark stands on: nothing, the surface colour, or the tint of a well. */
internal enum class PasMarkGround { None, Surface, Well }

/** The mark of an operator: its own logo, or Passerelle's neutral mark in its colour. */
@Immutable
internal sealed interface OperatorMarkUiModel {
    /**
     * The operator's logo tile (a trademark of its owner, see brand/NOTICE.md). Falls back to
     * the neutral mark for brands without a logo.
     */
    data class Logo(val brand: PasOperatorBrand) : OperatorMarkUiModel

    /** Passerelle's symbol tinted with the brand colour. */
    data class Neutral(val brand: PasOperatorBrand, val ground: PasMarkGround = PasMarkGround.None) : OperatorMarkUiModel
}
