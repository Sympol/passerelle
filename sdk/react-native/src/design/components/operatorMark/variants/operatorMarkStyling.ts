import type { ImageSourcePropType, ViewStyle } from 'react-native';
import airtelMoney from '../../../../../assets/brand/airtel_money.png';
import moovMoney from '../../../../../assets/brand/moov_money.png';
import mpesa from '../../../../../assets/brand/mpesa.png';
import mtnMomo from '../../../../../assets/brand/mtn_momo.png';
import orangeMoney from '../../../../../assets/brand/orange_money.png';
import wave from '../../../../../assets/brand/wave.png';
import { PasShapes } from '../../../tokens/tokens.generated.js';
import type { PasOperatorBrand } from '../models/operatorMarkUiModel.js';

interface LogoStyling {
  readonly source: ImageSourcePropType;
  readonly corners: ViewStyle;
  readonly bordered?: boolean;
}

/** The logo tile shipped for each brand, if any. */
export const LOGOS: Partial<Record<PasOperatorBrand, LogoStyling>> = {
  mtn_momo: { source: mtnMomo, corners: PasShapes.badge },
  // Orange's logo is a square by rule and Wave's icon carries its own corners.
  orange_money: { source: orangeMoney, corners: {} },
  wave: { source: wave, corners: {} },
  // M-Pesa's and Moov's tiles are white: they need a hairline to read on a white surface.
  mpesa: { source: mpesa, corners: PasShapes.badge, bordered: true },
  airtel_money: { source: airtelMoney, corners: PasShapes.badge },
  moov_money: { source: moovMoney, corners: PasShapes.badge, bordered: true },
};
