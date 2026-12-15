import 'package:flutter/widgets.dart';

import '../../../foundation/pas_theme.dart';
import '../../../tokens/pas_tokens.g.dart';
import '../models/crossing_ui_model.dart';
import '../primitives/crossing_primitive.dart';

/// Waiting: slate, the minor bank faint and breathing. Joined: green. Parted: red, apart. Faded: grey.
({Color major, Color minor, double shift}) crossingColors(PasCrossingState s, PasserelleColors c) => switch (s) {
  PasCrossingState.waiting => (
    major: c.pending,
    minor: c.pending.withValues(alpha: PasAlpha.crossingWaiting),
    shift: 0.0,
  ),
  PasCrossingState.joined => (major: c.success, minor: c.success, shift: 0.0),
  PasCrossingState.parted => (major: c.danger, minor: c.danger.withValues(alpha: PasAlpha.crossingParted), shift: 1.0),
  PasCrossingState.faded => (major: c.lineStrong, minor: c.lineStrong, shift: 0.0),
};

class CrossingStatus extends StatelessWidget {
  const CrossingStatus(this.model, {super.key});

  final StatusCrossingUiModel model;

  @override
  Widget build(BuildContext context) {
    final r = crossingColors(model.state, PasserelleTheme.colorsOf(context));
    return CrossingPrimitive(
      major: r.major,
      minor: r.minor,
      shift: r.shift,
      breathing: model.state == PasCrossingState.waiting,
      breatheLow: PasAlpha.breatheLow,
      width: PasSize.crossing,
      change: PasDuration.crossing,
      breathe: PasDuration.breathe,
      label: model.accessibilityLabel,
    );
  }
}
