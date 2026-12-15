import 'package:flutter/widgets.dart';

import '../../../foundation/pas_theme.dart';
import '../../../tokens/pas_tokens.g.dart';
import '../models/operator_mark_ui_model.dart';
import '../primitives/mark_primitives.dart';
import 'operator_mark_styling.dart';

class OperatorMarkNeutral extends StatelessWidget {
  const OperatorMarkNeutral(this.model, {super.key});

  final NeutralOperatorMarkUiModel model;

  @override
  Widget build(BuildContext context) {
    final c = PasserelleTheme.colorsOf(context);
    return SymbolTilePrimitive(
      color: model.brand.color,
      tile: model.raised ? c.surface : c.well,
      size: PasSize.logo,
      radius: PasShapes.badge,
    );
  }
}

class OperatorMarkLogo extends StatelessWidget {
  const OperatorMarkLogo(this.model, {super.key});

  final LogoOperatorMarkUiModel model;

  @override
  Widget build(BuildContext context) {
    final asset = model.brand.logoAsset;
    if (asset == null) return OperatorMarkNeutral(NeutralOperatorMarkUiModel(model.brand));
    return LogoTilePrimitive(
      asset: asset,
      size: PasSize.logo,
      radius: model.brand.logoRadius,
      border: model.brand.logoNeedsBorder ? PasserelleTheme.colorsOf(context).line : null,
    );
  }
}
