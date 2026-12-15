import 'package:flutter/widgets.dart';

import 'models/operator_mark_ui_model.dart';
import 'variants/operator_mark_variants.dart';

/// The mark of a mobile money operator.
class PasOperatorMark extends StatelessWidget {
  const PasOperatorMark(this.model, {super.key});

  final OperatorMarkUiModel model;

  @override
  Widget build(BuildContext context) => switch (model) {
    LogoOperatorMarkUiModel m => OperatorMarkLogo(m),
    NeutralOperatorMarkUiModel m => OperatorMarkNeutral(m),
  };
}
