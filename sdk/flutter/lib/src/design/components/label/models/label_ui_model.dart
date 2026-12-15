import 'package:flutter/foundation.dart';

/// A field's state, which colours its label.
enum PasFieldState { idle, focused, error }

/// The short label above a field or a group of choices.
sealed class LabelUiModel {
  const LabelUiModel();

  const factory LabelUiModel.field(String text, {PasFieldState state}) = FieldLabelUiModel;
}

@immutable
final class FieldLabelUiModel extends LabelUiModel {
  const FieldLabelUiModel(this.text, {this.state = PasFieldState.idle});

  final String text;
  final PasFieldState state;
}
