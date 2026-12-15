import 'package:flutter/widgets.dart';

import '../../../foundation/pas_theme.dart';
import '../../../tokens/pas_tokens.g.dart';
import '../models/badge_ui_model.dart';
import '../primitives/badge_primitive.dart';

({Color content, Color background}) badgeColors(PasBadgeTone tone, PasserelleColors c) => switch (tone) {
  PasBadgeTone.pending => (content: c.pending, background: c.pendingSurface),
  PasBadgeTone.success => (content: c.success, background: c.successSurface),
  PasBadgeTone.danger => (content: c.danger, background: c.dangerSurface),
};

class BadgeText extends StatelessWidget {
  const BadgeText(this.model, {super.key});

  final TextBadgeUiModel model;

  @override
  Widget build(BuildContext context) {
    final colors = badgeColors(model.tone, PasserelleTheme.colorsOf(context));
    return BadgePrimitive(
      text: model.text,
      style: PasTypography.mono.copyWith(color: colors.content),
      background: colors.background,
      radius: PasShapes.badge,
      padding: const EdgeInsets.symmetric(horizontal: PasSpace.s5, vertical: PasSpace.s3),
    );
  }
}
