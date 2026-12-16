import 'package:flutter/widgets.dart';

/// A soft well: background and ring animate between states; [nudge] shakes it once when it changes to true.
class WellPrimitive extends StatefulWidget {
  const WellPrimitive({
    super.key,
    required this.background,
    required this.ring,
    required this.ringWidth,
    required this.radius,
    required this.minHeight,
    required this.padding,
    required this.duration,
    required this.curve,
    required this.nudge,
    required this.nudgeDistance,
    required this.nudgeDuration,
    required this.child,
  });

  final Color background;
  final Color ring;
  final double ringWidth;
  final BorderRadius radius;
  final double minHeight;
  final EdgeInsets padding;
  final Duration duration;
  final Curve curve;
  final bool nudge;
  final double nudgeDistance;
  final Duration nudgeDuration;
  final Widget child;

  @override
  State<WellPrimitive> createState() => _WellPrimitiveState();
}

class _WellPrimitiveState extends State<WellPrimitive> with SingleTickerProviderStateMixin {
  late final _nudge = AnimationController(vsync: this, duration: widget.nudgeDuration);

  @override
  void didUpdateWidget(WellPrimitive old) {
    super.didUpdateWidget(old);
    final reduce = MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    if (widget.nudge && !old.nudge && !reduce) _nudge.forward(from: 0);
  }

  @override
  void dispose() {
    _nudge.dispose();
    super.dispose();
  }

  /// -1, 1, -1/3, 0 of the distance, in four equal steps.
  double _offset(double v) {
    if (v == 0 || v == 1) return 0;
    const points = [0.0, -1.0, 1.0, -1 / 3, 0.0];
    final i = (v * 4).floor().clamp(0, 3);
    final t = v * 4 - i;
    return (points[i] + (points[i + 1] - points[i]) * t) * widget.nudgeDistance;
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: _nudge,
    builder: (context, child) => Transform.translate(offset: Offset(_offset(_nudge.value), 0), child: child),
    child: AnimatedContainer(
      duration: widget.duration,
      curve: widget.curve,
      constraints: BoxConstraints(minHeight: widget.minHeight),
      padding: widget.padding,
      decoration: BoxDecoration(color: widget.background, borderRadius: widget.radius),
      // Drawn over the well: a border in `decoration` would add its width to the padding.
      foregroundDecoration: BoxDecoration(
        borderRadius: widget.radius,
        border: Border.all(color: widget.ring, width: widget.ringWidth, strokeAlign: BorderSide.strokeAlignInside),
      ),
      child: widget.child,
    ),
  );
}
