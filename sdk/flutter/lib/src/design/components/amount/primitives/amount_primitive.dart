import 'package:flutter/widgets.dart';

/// Width of the narrow space between digit groups ("15 000"), in em of the figures.
/// Martian Mono has no narrow no-break space, so the gap is laid out here rather than left
/// to whichever fallback font the platform picks: every SDK draws the same amount.
const double groupGapEm = 0.3;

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
        for (final (i, group) in figures.split('\u202F').indexed) ...[
          if (i > 0) SizedBox(width: (figuresStyle.fontSize ?? 0) * groupGapEm),
          Text(group, style: figuresStyle),
        ],
        SizedBox(width: gap),
        Padding(
          padding: EdgeInsets.only(bottom: unitLift),
          child: Text(unit, style: unitStyle),
        ),
      ],
    ),
  );
}
