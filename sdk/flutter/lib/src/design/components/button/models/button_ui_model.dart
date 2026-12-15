import 'package:flutter/foundation.dart';

/// A button. Primary: the one main action. Secondary: its mirror. Quiet: text only, for a way out.
sealed class ButtonUiModel {
  const ButtonUiModel(this.label, {this.enabled = true});

  final String label;
  final bool enabled;

  const factory ButtonUiModel.primary(String label, {bool enabled}) = PrimaryButtonUiModel;
  const factory ButtonUiModel.secondary(String label, {bool enabled}) = SecondaryButtonUiModel;
  const factory ButtonUiModel.quiet(String label, {bool enabled}) = QuietButtonUiModel;
}

@immutable
final class PrimaryButtonUiModel extends ButtonUiModel {
  const PrimaryButtonUiModel(super.label, {super.enabled});
}

@immutable
final class SecondaryButtonUiModel extends ButtonUiModel {
  const SecondaryButtonUiModel(super.label, {super.enabled});
}

@immutable
final class QuietButtonUiModel extends ButtonUiModel {
  const QuietButtonUiModel(super.label, {super.enabled});
}
