import 'dart:math' as math;

import 'package:flutter/widgets.dart';

/// The golden rectangle of the symbol: 100 x 61.8.
const rivesRatio = 100 / 61.8;

/// Les deux rives, the Passerelle symbol: two quarter discs of radius 1/phi and 1/phi squared
/// on a golden rectangle, touching at one point, the moment of the payment.
class RivesPainter extends CustomPainter {
  RivesPainter({required this.major, required this.minor, this.minorShift = 0});

  final Color major;
  final Color minor;

  /// 0: the banks touch. 1: the minor bank moved away by 8% of the width.
  final double minorShift;

  @override
  void paint(Canvas canvas, Size size) {
    final u = size.width / 100;
    final base = 61.8 * u;
    canvas.drawArc(
      Rect.fromCircle(center: Offset(0, base), radius: 61.8 * u),
      -math.pi / 2,
      math.pi / 2,
      true,
      Paint()..color = major,
    );
    final cx = (100 + minorShift * 8) * u;
    canvas.drawArc(
      Rect.fromCircle(center: Offset(cx, base), radius: 38.2 * u),
      math.pi,
      math.pi / 2,
      true,
      Paint()..color = minor,
    );
  }

  @override
  bool shouldRepaint(RivesPainter old) => old.major != major || old.minor != minor || old.minorShift != minorShift;
}
