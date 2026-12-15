import 'package:flutter/widgets.dart';

class BadgePrimitive extends StatelessWidget {
  const BadgePrimitive({
    super.key,
    required this.text,
    required this.style,
    required this.background,
    required this.radius,
    required this.padding,
  });

  final String text;
  final TextStyle style;
  final Color background;
  final BorderRadius radius;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) => Container(
    padding: padding,
    decoration: BoxDecoration(color: background, borderRadius: radius),
    child: Text(text, style: style),
  );
}
