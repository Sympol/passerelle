import 'package:flutter/widgets.dart';

import 'models/summary_ui_model.dart';
import 'variants/summary_receipt.dart';

/// A short receipt of what happened.
class PasSummary extends StatelessWidget {
  const PasSummary(this.model, {super.key});

  final SummaryUiModel model;

  @override
  Widget build(BuildContext context) => switch (model) {
    ReceiptSummaryUiModel m => SummaryReceipt(m),
  };
}
