import 'package:flutter/widgets.dart';

import '../../../foundation/pas_theme.dart';
import '../../../tokens/pas_tokens.g.dart';
import '../../label/models/label_ui_model.dart';

class WellColors {
  const WellColors(this.background, this.ring, this.ringWidth);
  final Color background;
  final Color ring;
  final double ringWidth;
}

/// Idle: a tint. Focused: the surface and a cobalt ring. Error: red surface and ring.
WellColors wellColors(PasFieldState state, PasserelleColors c) => switch (state) {
  PasFieldState.idle => WellColors(c.well, c.focus.withValues(alpha: 0), PasSize.ringFocus),
  PasFieldState.focused => WellColors(c.surface, c.focus, PasSize.ringFocus),
  PasFieldState.error => WellColors(c.dangerSurface, c.danger, PasSize.ringError),
};
