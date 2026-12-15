import 'package:flutter/widgets.dart';

/// A tappable surface with a centred label. Fills the width when [expand] is set.
class ButtonPrimitive extends StatelessWidget {
  const ButtonPrimitive({
    super.key,
    required this.label,
    required this.onClick,
    required this.labelStyle,
    required this.background,
    required this.radius,
    required this.minHeight,
    required this.padding,
    required this.disabledOpacity,
    required this.duration,
    required this.expand,
  });

  final String label;
  final VoidCallback? onClick;
  final TextStyle labelStyle;
  final Color? background;
  final BorderRadius radius;
  final double minHeight;
  final EdgeInsets padding;
  final double disabledOpacity;
  final Duration duration;
  final bool expand;

  @override
  Widget build(BuildContext context) {
    final enabled = onClick != null;
    return Semantics(
      button: true,
      enabled: enabled,
      child: GestureDetector(
        onTap: onClick,
        behavior: HitTestBehavior.opaque,
        child: AnimatedOpacity(
          opacity: enabled ? 1 : disabledOpacity,
          duration: duration,
          child: Container(
            constraints: BoxConstraints(minHeight: minHeight),
            width: expand ? double.infinity : null,
            alignment: expand ? Alignment.center : null,
            padding: padding,
            decoration: background == null ? null : BoxDecoration(color: background, borderRadius: radius),
            child: Text(label, style: labelStyle, textAlign: TextAlign.center),
          ),
        ),
      ),
    );
  }
}
