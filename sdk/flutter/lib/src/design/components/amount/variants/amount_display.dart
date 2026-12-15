import 'package:flutter/widgets.dart';

import '../../../foundation/pas_theme.dart';
import '../../../tokens/pas_tokens.g.dart';
import '../models/amount_ui_model.dart';
import '../primitives/amount_primitive.dart';

class AmountDisplay extends StatelessWidget {
  const AmountDisplay(this.model, {super.key});

  final DisplayAmountUiModel model;

  @override
  Widget build(BuildContext context) {
    final c = PasserelleTheme.colorsOf(context);
    return AmountPrimitive(
      figures: model.figures,
      unit: model.unit,
      label: model.accessibilityLabel,
      figuresStyle: PasTypography.amount.copyWith(color: c.text),
      unitStyle: PasTypography.lead.copyWith(color: c.textMuted, fontWeight: PasTypeTokens.field.weight),
      gap: PasSpace.s4,
      unitLift: PasSize.unitGap,
    );
  }
}
