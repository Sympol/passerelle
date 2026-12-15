import 'package:flutter/foundation.dart';

import '../../operator_mark/models/operator_mark_ui_model.dart';

/// One operator the customer can pick.
@immutable
class OperatorOptionUiModel {
  const OperatorOptionUiModel({required this.label, required this.mark});

  final String label;
  final OperatorMarkUiModel mark;
}

/// The operators, two per row; the chosen one carries a cobalt ring.
sealed class OperatorChoiceUiModel {
  const OperatorChoiceUiModel();

  const factory OperatorChoiceUiModel.grid({
    required List<OperatorOptionUiModel> options,
    int? selectedIndex,
    bool enabled,
  }) = GridOperatorChoiceUiModel;
}

@immutable
final class GridOperatorChoiceUiModel extends OperatorChoiceUiModel {
  const GridOperatorChoiceUiModel({required this.options, this.selectedIndex, this.enabled = true});

  final List<OperatorOptionUiModel> options;
  final int? selectedIndex;
  final bool enabled;
}
