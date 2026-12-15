import 'package:flutter/widgets.dart';

import '../../operator_mark/primitives/rives_painter.dart';

/// The symbol drawn with resolved colours, animating from what it showed before.
class CrossingPrimitive extends StatefulWidget {
  const CrossingPrimitive({
    super.key,
    required this.major,
    required this.minor,
    required this.shift,
    required this.breathing,
    required this.breatheLow,
    required this.width,
    required this.change,
    required this.breathe,
    required this.label,
  });

  final Color major;
  final Color minor;
  final double shift;
  final bool breathing;
  final double breatheLow;
  final double width;
  final Duration change;
  final Duration breathe;
  final String label;

  @override
  State<CrossingPrimitive> createState() => _CrossingPrimitiveState();
}

class _CrossingPrimitiveState extends State<CrossingPrimitive> with TickerProviderStateMixin {
  late final _breathe = AnimationController(vsync: this, duration: widget.breathe);
  late final _change = AnimationController(vsync: this, duration: widget.change, value: 1);
  ({Color major, Color minor, double shift})? _from;
  ({Color major, Color minor, double shift})? _last;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _syncBreathing();
  }

  @override
  void didUpdateWidget(CrossingPrimitive old) {
    super.didUpdateWidget(old);
    if (old.major != widget.major || old.minor != widget.minor || old.shift != widget.shift) {
      _from = _last;
      _change.forward(from: 0);
    }
    _syncBreathing();
  }

  void _syncBreathing() {
    final reduce = MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    if (widget.breathing && !reduce) {
      if (!_breathe.isAnimating) _breathe.repeat(reverse: true);
    } else {
      _breathe.stop();
      _breathe.value = 1;
    }
  }

  @override
  void dispose() {
    _breathe.dispose();
    _change.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Semantics(
    label: widget.label,
    image: true,
    child: AnimatedBuilder(
      animation: Listenable.merge([_breathe, _change]),
      builder: (context, _) {
        final t = Curves.fastOutSlowIn.transform(_change.value);
        final from = _from ?? (major: widget.major, minor: widget.minor, shift: widget.shift);
        final major = Color.lerp(from.major, widget.major, t)!;
        final minor = Color.lerp(from.minor, widget.minor, t)!;
        final shift = from.shift + (widget.shift - from.shift) * t;
        _last = (major: major, minor: minor, shift: shift);
        final b = widget.breathing
            ? widget.breatheLow + (1 - widget.breatheLow) * Curves.fastOutSlowIn.transform(_breathe.value)
            : 1.0;
        return CustomPaint(
          size: Size(widget.width, widget.width / rivesRatio),
          painter: RivesPainter(
            major: major,
            minor: minor.withValues(alpha: minor.a * b),
            minorShift: shift,
          ),
        );
      },
    ),
  );
}
