import 'package:flutter/widgets.dart';

import '../../../tokens/pas_tokens.g.dart';
import '../models/operator_mark_ui_model.dart';

extension OperatorBrandStyling on PasOperatorBrand {
  Color get color => switch (this) {
    PasOperatorBrand.mtnMomo => PasOperatorColors.mtnMomo,
    PasOperatorBrand.orangeMoney => PasOperatorColors.orangeMoney,
    PasOperatorBrand.wave => PasOperatorColors.wave,
    PasOperatorBrand.mpesa => PasOperatorColors.mpesa,
    PasOperatorBrand.airtelMoney => PasOperatorColors.airtelMoney,
    PasOperatorBrand.moovMoney => PasOperatorColors.moovMoney,
  };

  /// The logo tile shipped for this brand, if any.
  String? get logoAsset => switch (this) {
    PasOperatorBrand.mtnMomo => 'assets/brand/mtn_momo.png',
    PasOperatorBrand.orangeMoney => 'assets/brand/orange_money.png',
    PasOperatorBrand.wave => 'assets/brand/wave.png',
    PasOperatorBrand.mpesa => 'assets/brand/mpesa.png',
    PasOperatorBrand.airtelMoney => 'assets/brand/airtel_money.png',
    PasOperatorBrand.moovMoney => 'assets/brand/moov_money.png',
  };

  /// Orange's logo is a square by rule and Wave's icon carries its own corners.
  BorderRadius get logoRadius =>
      this == PasOperatorBrand.orangeMoney || this == PasOperatorBrand.wave ? BorderRadius.zero : PasShapes.badge;

  /// M-Pesa's and Moov's tiles are white: they need a hairline to read on a white surface.
  bool get logoNeedsBorder => this == PasOperatorBrand.mpesa || this == PasOperatorBrand.moovMoney;
}
