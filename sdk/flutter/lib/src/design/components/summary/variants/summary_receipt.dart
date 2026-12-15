import 'package:flutter/widgets.dart';

import '../../../foundation/pas_theme.dart';
import '../../../tokens/pas_tokens.g.dart';
import '../models/summary_ui_model.dart';
import '../primitives/summary_primitives.dart';

class SummaryReceipt extends StatelessWidget {
  const SummaryReceipt(this.model, {super.key});

  final ReceiptSummaryUiModel model;

  @override
  Widget build(BuildContext context) {
    final c = PasserelleTheme.colorsOf(context);
    final line = HairlinePrimitive(color: c.line, thickness: PasSize.divider);
    return Column(
      children: [
        line,
        const SizedBox(height: PasSpace.s4),
        for (final row in model.rows)
          SummaryRowPrimitive(
            label: row.label,
            value: row.value,
            labelStyle: PasTypography.caption.copyWith(color: c.textMuted),
            valueStyle: switch (row.style) {
              PasSummaryValue.number => PasTypography.monoSmall.copyWith(color: c.text),
              PasSummaryValue.strong => PasTypography.caption.copyWith(
                color: c.text,
                fontWeight: PasTypeTokens.button.weight,
              ),
            },
            padding: const EdgeInsets.symmetric(vertical: PasSpace.s3),
          ),
        const SizedBox(height: PasSpace.s4),
        line,
      ],
    );
  }
}
