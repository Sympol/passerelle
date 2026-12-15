import 'package:flutter/widgets.dart';

import 'models/operator_choice_ui_model.dart';
import 'variants/operator_choice_grid.dart';

/// The operators to pay with. [onOptionSelected] receives the tapped index.
class PasOperatorChoice extends StatelessWidget {
  const PasOperatorChoice(this.model, {super.key, required this.onOptionSelected});

  final OperatorChoiceUiModel model;
  final ValueChanged<int> onOptionSelected;

  @override
  Widget build(BuildContext context) => switch (model) {
    GridOperatorChoiceUiModel m => OperatorChoiceGrid(m, onOptionSelected: onOptionSelected),
  };
}
