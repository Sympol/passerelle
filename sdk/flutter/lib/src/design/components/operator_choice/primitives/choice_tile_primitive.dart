import 'package:flutter/widgets.dart';

/// A selectable tile: [leading], a gap, then [label].
class ChoiceTilePrimitive extends StatelessWidget {
  const ChoiceTilePrimitive({
    super.key,
    required this.selected,
    required this.onClick,
    required this.background,
    required this.ring,
    required this.ringWidth,
    required this.radius,
    required this.minHeight,
    required this.padding,
    required this.gap,
    required this.duration,
    required this.curve,
    required this.leading,
    required this.label,
  });

  final bool selected;
  final VoidCallback? onClick;
  final Color background;
  final Color ring;
  final double ringWidth;
  final BorderRadius radius;
  final double minHeight;
  final EdgeInsets padding;
  final double gap;
  final Duration duration;
  final Curve curve;
  final Widget leading;
  final Widget label;

  @override
  Widget build(BuildContext context) => Semantics(
    inMutuallyExclusiveGroup: true,
    checked: selected,
    button: true,
    child: GestureDetector(
      onTap: onClick,
      behavior: HitTestBehavior.opaque,
      child: AnimatedContainer(
        duration: duration,
        curve: curve,
        constraints: BoxConstraints(minHeight: minHeight),
        padding: padding,
        decoration: BoxDecoration(color: background, borderRadius: radius),
        // Drawn over the tile: a border in `decoration` would add its width to the padding.
        foregroundDecoration: BoxDecoration(
          borderRadius: radius,
          border: Border.all(color: ring, width: ringWidth, strokeAlign: BorderSide.strokeAlignInside),
        ),
        child: Row(
          children: [
            leading,
            SizedBox(width: gap),
            Expanded(child: label),
          ],
        ),
      ),
    ),
  );
}
