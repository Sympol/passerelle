import 'package:flutter/widgets.dart';

class LabelPrimitive extends StatelessWidget {
  const LabelPrimitive({
    super.key,
    required this.text,
    required this.style,
    required this.gap,
    required this.duration,
    required this.curve,
  });

  final String text;
  final TextStyle style;
  final double gap;
  final Duration duration;
  final Curve curve;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.only(bottom: gap),
    child: AnimatedDefaultTextStyle(duration: duration, curve: curve, style: style, child: Text(text)),
  );
}
