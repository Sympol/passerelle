import 'package:flutter/widgets.dart';

class TextPrimitive extends StatelessWidget {
  const TextPrimitive({
    super.key,
    required this.text,
    required this.style,
    required this.align,
    this.heading = false,
    this.announce = false,
  });

  final String text;
  final TextStyle style;
  final TextAlign align;
  final bool heading;
  final bool announce;

  @override
  Widget build(BuildContext context) {
    final t = Text(text, style: style, textAlign: align);
    if (!heading && !announce) return t;
    return Semantics(header: heading, liveRegion: announce, child: t);
  }
}
