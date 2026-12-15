import 'package:flutter/widgets.dart';

import '../../../foundation/pas_theme.dart';
import '../../../tokens/pas_tokens.g.dart';
import '../../operator_mark/pas_operator_mark.dart';
import '../models/operator_choice_ui_model.dart';
import '../primitives/choice_tile_primitive.dart';

class OperatorChoiceGrid extends StatelessWidget {
  const OperatorChoiceGrid(this.model, {super.key, required this.onOptionSelected});

  final GridOperatorChoiceUiModel model;
  final ValueChanged<int> onOptionSelected;

  @override
  Widget build(BuildContext context) {
    final rows = <Widget>[];
    for (var i = 0; i < model.options.length; i += 2) {
      if (rows.isNotEmpty) rows.add(const SizedBox(height: PasSpace.s4));
      rows.add(
        Row(
          children: [
            Expanded(child: _tile(context, i)),
            const SizedBox(width: PasSpace.s4),
            Expanded(child: i + 1 < model.options.length ? _tile(context, i + 1) : const SizedBox()),
          ],
        ),
      );
    }
    return Column(children: rows);
  }

  Widget _tile(BuildContext context, int index) {
    final c = PasserelleTheme.colorsOf(context);
    final option = model.options[index];
    final on = index == model.selectedIndex;
    return ChoiceTilePrimitive(
      selected: on,
      onClick: model.enabled ? () => onOptionSelected(index) : null,
      background: on ? c.surface : c.well,
      ring: on ? c.focus : c.focus.withValues(alpha: 0),
      ringWidth: PasSize.ringFocus,
      radius: PasShapes.input,
      minHeight: PasSize.control,
      padding: const EdgeInsets.symmetric(horizontal: PasSpace.s5, vertical: PasSpace.s3),
      gap: PasSpace.s4,
      duration: PasDuration.fast,
      curve: PasEasing.out,
      leading: PasOperatorMark(option.mark),
      label: Text(
        option.label,
        style: PasTypography.field.copyWith(
          color: c.text,
          fontWeight: on ? PasTypeTokens.button.weight : PasTypeTokens.field.weight,
        ),
      ),
    );
  }
}
