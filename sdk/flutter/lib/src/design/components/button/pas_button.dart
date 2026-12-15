import 'package:flutter/widgets.dart';

import 'models/button_ui_model.dart';
import 'variants/button_variants.dart';

/// The system's button. [onClick] fires only while the model is enabled.
class PasButton extends StatelessWidget {
  const PasButton(this.model, {super.key, required this.onClick});

  final ButtonUiModel model;
  final VoidCallback onClick;

  @override
  Widget build(BuildContext context) => switch (model) {
    PrimaryButtonUiModel m => ButtonFilled(m, onClick: onClick),
    SecondaryButtonUiModel m => ButtonFilled(m, onClick: onClick),
    QuietButtonUiModel m => ButtonQuiet(m, onClick: onClick),
  };
}
