import 'package:flutter/widgets.dart';

import '../../../foundation/pas_theme.dart';
import '../../../tokens/pas_tokens.g.dart';
import '../models/text_ui_model.dart';

extension PasTextStyleResolve on PasTextStyle {
  TextStyle resolve({bool emphasis = false}) {
    final base = switch (this) {
      PasTextStyle.caption => PasTypography.caption,
      PasTextStyle.label => PasTypography.label,
      PasTextStyle.body => PasTypography.body,
      PasTextStyle.field => PasTypography.field,
      PasTextStyle.lead => PasTypography.lead,
      PasTextStyle.leadStrong => PasTypography.lead.copyWith(fontWeight: PasTypeTokens.title.weight),
      PasTextStyle.title => PasTypography.title,
      PasTextStyle.button => PasTypography.button,
      PasTextStyle.mono => PasTypography.mono,
      PasTextStyle.monoSmall => PasTypography.monoSmall,
    };
    return emphasis ? base.copyWith(fontWeight: _bolder(base.fontWeight ?? FontWeight.w400)) : base;
  }

  static FontWeight _bolder(FontWeight w) =>
      FontWeight.values[(FontWeight.values.indexOf(w) + 1).clamp(0, FontWeight.values.length - 1)];
}

extension PasTextToneResolve on PasTextTone {
  Color resolve(PasserelleColors c) => switch (this) {
    PasTextTone.normal => c.text,
    PasTextTone.muted => c.textMuted,
    PasTextTone.danger => c.danger,
    PasTextTone.pending => c.pending,
  };
}
