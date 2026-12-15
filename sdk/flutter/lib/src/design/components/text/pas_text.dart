import 'package:flutter/widgets.dart';

import 'models/text_ui_model.dart';
import 'variants/text_plain.dart';

/// Text in the system's type scale and tones.
class PasText extends StatelessWidget {
  const PasText(this.model, {super.key});

  final TextUiModel model;

  @override
  Widget build(BuildContext context) => switch (model) {
    PlainTextUiModel m => TextPlain(m),
  };
}
