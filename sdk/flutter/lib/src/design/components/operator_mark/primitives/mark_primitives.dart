import 'package:flutter/widgets.dart';

import 'rives_painter.dart';

/// An image tile clipped to [radius], with an optional hairline [border].
class LogoTilePrimitive extends StatelessWidget {
  const LogoTilePrimitive({super.key, required this.asset, required this.size, required this.radius, this.border});

  final String asset;
  final double size;
  final BorderRadius radius;
  final Color? border;

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    foregroundDecoration: border == null
        ? null
        : BoxDecoration(
            borderRadius: radius,
            border: Border.all(color: border!),
          ),
    child: ClipRRect(
      borderRadius: radius,
      child: Image.asset(asset, package: 'passerelle', width: size, height: size, filterQuality: FilterQuality.medium),
    ),
  );
}

/// The symbol in one colour on a tile.
class SymbolTilePrimitive extends StatelessWidget {
  const SymbolTilePrimitive({
    super.key,
    required this.color,
    required this.tile,
    required this.size,
    required this.radius,
  });

  final Color color;
  final Color tile;
  final double size;
  final BorderRadius radius;

  @override
  Widget build(BuildContext context) {
    final width = size * 0.618;
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(color: tile, borderRadius: radius),
      child: CustomPaint(
        size: Size(width, width / rivesRatio),
        painter: RivesPainter(major: color, minor: color),
      ),
    );
  }
}
