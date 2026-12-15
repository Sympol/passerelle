import 'package:flutter/widgets.dart';

import 'models/amount_ui_model.dart';
import 'variants/amount_display.dart';

/// "15 000 FCFA": the figures in Martian Mono, the unit smaller and muted.
class PasAmount extends StatelessWidget {
  const PasAmount(this.model, {super.key});

  final AmountUiModel model;

  @override
  Widget build(BuildContext context) => switch (model) {
    DisplayAmountUiModel m => AmountDisplay(m),
  };
}
