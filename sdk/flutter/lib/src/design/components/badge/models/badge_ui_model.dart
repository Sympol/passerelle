import 'package:flutter/foundation.dart';

enum PasBadgeTone { pending, success, danger }

/// A short status in a tinted badge, e.g. a countdown.
sealed class BadgeUiModel {
  const BadgeUiModel();

  const factory BadgeUiModel.text(String text, {PasBadgeTone tone}) = TextBadgeUiModel;
}

@immutable
final class TextBadgeUiModel extends BadgeUiModel {
  const TextBadgeUiModel(this.text, {this.tone = PasBadgeTone.pending});

  final String text;
  final PasBadgeTone tone;
}
