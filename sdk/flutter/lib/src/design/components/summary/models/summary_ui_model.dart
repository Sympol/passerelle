import 'package:flutter/foundation.dart';

/// How a value reads: a word in bold, or a number in mono.
enum PasSummaryValue { strong, number }

@immutable
class SummaryRowUiModel {
  const SummaryRowUiModel({required this.label, required this.value, this.style = PasSummaryValue.strong});

  final String label;
  final String value;
  final PasSummaryValue style;
}

/// A short receipt: rows of label and value between two hairlines.
sealed class SummaryUiModel {
  const SummaryUiModel();

  const factory SummaryUiModel.receipt(List<SummaryRowUiModel> rows) = ReceiptSummaryUiModel;
}

@immutable
final class ReceiptSummaryUiModel extends SummaryUiModel {
  const ReceiptSummaryUiModel(this.rows);
  final List<SummaryRowUiModel> rows;
}
