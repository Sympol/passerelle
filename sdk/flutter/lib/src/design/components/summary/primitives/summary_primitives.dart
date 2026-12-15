import 'package:flutter/widgets.dart';

class SummaryRowPrimitive extends StatelessWidget {
  const SummaryRowPrimitive({
    super.key,
    required this.label,
    required this.value,
    required this.labelStyle,
    required this.valueStyle,
    required this.padding,
  });

  final String label;
  final String value;
  final TextStyle labelStyle;
  final TextStyle valueStyle;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) => Padding(
    padding: padding,
    child: Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(label, style: labelStyle),
        Text(value, style: valueStyle),
      ],
    ),
  );
}

class HairlinePrimitive extends StatelessWidget {
  const HairlinePrimitive({super.key, required this.color, required this.thickness});

  final Color color;
  final double thickness;

  @override
  Widget build(BuildContext context) => Container(height: thickness, color: color);
}
