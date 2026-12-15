import 'package:flutter/foundation.dart';

/// An amount to pay: the figures already formatted, the unit beside them.
sealed class AmountUiModel {
  const AmountUiModel();

  const factory AmountUiModel.display({
    required String figures,
    required String unit,
    required String accessibilityLabel,
  }) = DisplayAmountUiModel;
}

@immutable
final class DisplayAmountUiModel extends AmountUiModel {
  const DisplayAmountUiModel({required this.figures, required this.unit, required this.accessibilityLabel});

  /// "15 000".
  final String figures;

  /// "FCFA".
  final String unit;
  final String accessibilityLabel;
}
