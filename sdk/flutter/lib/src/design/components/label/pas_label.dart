import 'package:flutter/widgets.dart';

import 'models/label_ui_model.dart';
import 'variants/label_field.dart';

/// The label above a field or a group of choices.
class PasLabel extends StatelessWidget {
  const PasLabel(this.model, {super.key});

  final LabelUiModel model;

  @override
  Widget build(BuildContext context) => switch (model) {
    FieldLabelUiModel m => LabelField(m),
  };
}
