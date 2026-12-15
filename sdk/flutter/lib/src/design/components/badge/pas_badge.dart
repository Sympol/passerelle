import 'package:flutter/widgets.dart';

import 'models/badge_ui_model.dart';
import 'variants/badge_text.dart';

/// A short status in a tinted badge.
class PasBadge extends StatelessWidget {
  const PasBadge(this.model, {super.key});

  final BadgeUiModel model;

  @override
  Widget build(BuildContext context) => switch (model) {
    TextBadgeUiModel m => BadgeText(m),
  };
}
