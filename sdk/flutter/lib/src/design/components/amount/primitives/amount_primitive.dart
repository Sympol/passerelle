import 'package:flutter/widgets.dart';

/// The figures, then the unit beside them.
class AmountPrimitive extends StatelessWidget {
  const AmountPrimitive({
    super.key,
    required this.figures,
    required this.unit,
    required this.label,
    required this.figuresStyle,
    required this.unitStyle,
    required this.gap,
    required this.unitLift,
  });

  final String figures;
  final String unit;
  final String label;
  final TextStyle figuresStyle;
  final TextStyle unitStyle;
  final double gap;

  /// How far the unit sits above the bottom of the figures.
  final double unitLift;

  @override
  Widget build(BuildContext context) => Semantics(
    label: label,
    excludeSemantics: true,
    child: Row(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        Text(figures, style: figuresStyle),
        SizedBox(width: gap),
        Padding(
          padding: EdgeInsets.only(bottom: unitLift),
          child: Text(unit, style: unitStyle),
        ),
      ],
    ),
  );
}
