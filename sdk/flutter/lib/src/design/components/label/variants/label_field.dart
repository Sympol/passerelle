import 'package:flutter/widgets.dart';

import '../../../foundation/pas_theme.dart';
import '../../../tokens/pas_tokens.g.dart';
import '../models/label_ui_model.dart';
import '../primitives/label_primitive.dart';

/// Cobalt on focus, red on error.
Color fieldStateColor(PasFieldState state, PasserelleColors c) => switch (state) {
  PasFieldState.idle => c.text,
  PasFieldState.focused => c.focus,
  PasFieldState.error => c.danger,
};

class LabelField extends StatelessWidget {
  const LabelField(this.model, {super.key});

  final FieldLabelUiModel model;

  @override
  Widget build(BuildContext context) => LabelPrimitive(
    text: model.text,
    style: PasTypography.label.copyWith(color: fieldStateColor(model.state, PasserelleTheme.colorsOf(context))),
    gap: PasSpace.s4,
    duration: PasDuration.fast,
    curve: PasEasing.out,
  );
}
