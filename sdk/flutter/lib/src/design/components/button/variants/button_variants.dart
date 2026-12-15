import 'package:flutter/widgets.dart';

import '../../../foundation/pas_theme.dart';
import '../../../tokens/pas_tokens.g.dart';
import '../models/button_ui_model.dart';
import '../primitives/button_primitive.dart';
import 'button_styling.dart';

class ButtonFilled extends StatelessWidget {
  const ButtonFilled(this.model, {super.key, required this.onClick});

  final ButtonUiModel model;
  final VoidCallback onClick;

  @override
  Widget build(BuildContext context) {
    final c = PasserelleTheme.colorsOf(context);
    final primary = model is PrimaryButtonUiModel;
    final colors = primary ? primaryColors(c) : secondaryColors(c);
    return ButtonPrimitive(
      label: model.label,
      onClick: model.enabled ? onClick : null,
      labelStyle: buttonLabel(colors.content),
      background: colors.background,
      radius: primary ? primaryShape : secondaryShape,
      minHeight: PasSize.control,
      padding: const EdgeInsets.symmetric(horizontal: PasSpace.s6),
      disabledOpacity: PasAlpha.disabled,
      duration: PasDuration.fast,
      expand: true,
    );
  }
}

class ButtonQuiet extends StatelessWidget {
  const ButtonQuiet(this.model, {super.key, required this.onClick});

  final QuietButtonUiModel model;
  final VoidCallback onClick;

  @override
  Widget build(BuildContext context) {
    final colors = quietColors(PasserelleTheme.colorsOf(context));
    return ButtonPrimitive(
      label: model.label,
      onClick: model.enabled ? onClick : null,
      labelStyle: buttonLabel(colors.content),
      background: null,
      radius: secondaryShape,
      minHeight: 0,
      padding: const EdgeInsets.all(PasSpace.s4),
      disabledOpacity: PasAlpha.disabled,
      duration: PasDuration.fast,
      expand: false,
    );
  }
}
