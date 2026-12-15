import 'package:flutter/widgets.dart';

import '../../../foundation/pas_theme.dart';
import '../../../tokens/pas_tokens.g.dart';

class ButtonColors {
  const ButtonColors(this.background, this.content);
  final Color? background;
  final Color content;
}

ButtonColors primaryColors(PasserelleColors c) => ButtonColors(c.primary, c.onPrimary);
ButtonColors secondaryColors(PasserelleColors c) => ButtonColors(c.secondary, c.onSecondary);
ButtonColors quietColors(PasserelleColors c) => ButtonColors(null, c.textMuted);

/// Primary: minor corner top left. Secondary: its mirror, bottom right.
const primaryShape = PasShapes.button;
const secondaryShape = PasShapes.buttonSecondary;

TextStyle buttonLabel(Color color) => PasTypography.button.copyWith(color: color);
