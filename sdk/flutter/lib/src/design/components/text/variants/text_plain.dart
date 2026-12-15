import 'package:flutter/widgets.dart';

import '../../../foundation/pas_theme.dart';
import '../models/text_ui_model.dart';
import '../primitives/text_primitive.dart';
import 'text_styling.dart';

class TextPlain extends StatelessWidget {
  const TextPlain(this.model, {super.key});

  final PlainTextUiModel model;

  @override
  Widget build(BuildContext context) => TextPrimitive(
    text: model.text,
    style: model.style
        .resolve(emphasis: model.emphasis)
        .copyWith(color: model.tone.resolve(PasserelleTheme.colorsOf(context))),
    align: model.align == PasTextAlign.center ? TextAlign.center : TextAlign.start,
    heading: model.heading,
    announce: model.announce,
  );
}
