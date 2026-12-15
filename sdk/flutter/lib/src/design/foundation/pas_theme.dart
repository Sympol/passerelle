import 'package:flutter/widgets.dart';

import '../tokens/pas_tokens.g.dart';

/// Gives the design system its colours. It follows the system theme unless [colors] is set.
class PasserelleTheme extends InheritedWidget {
  const PasserelleTheme({super.key, this.colors, required super.child});

  final PasserelleColors? colors;

  static PasserelleColors colorsOf(BuildContext context) {
    final theme = context.dependOnInheritedWidgetOfExactType<PasserelleTheme>();
    if (theme?.colors != null) return theme!.colors!;
    final dark = MediaQuery.maybePlatformBrightnessOf(context) == Brightness.dark;
    return dark ? PasserelleColors.dark : PasserelleColors.light;
  }

  @override
  bool updateShouldNotify(PasserelleTheme old) => old.colors != colors;
}

/// The field well: a tint of the text colour, so it reads on any surface.
extension PasDerivedColors on PasserelleColors {
  Color get well => text.withValues(alpha: PasAlpha.well);
}

/// Lexend sets every word; Martian Mono sets amounts, numbers and references. Both SIL OFL.
abstract final class PasTypography {
  static const _package = 'passerelle';

  static TextStyle of(PasTypeToken t) => TextStyle(
    fontFamily: t.mono ? 'MartianMono' : 'Lexend',
    package: _package,
    fontSize: t.size,
    height: t.lineHeight / t.size,
    fontWeight: t.weight,
    letterSpacing: t.tracking * t.size,
  );

  static final caption = of(PasTypeTokens.caption);
  static final label = of(PasTypeTokens.label);
  static final body = of(PasTypeTokens.body);
  static final field = of(PasTypeTokens.field);
  static final lead = of(PasTypeTokens.lead);
  static final title = of(PasTypeTokens.title);
  static final button = of(PasTypeTokens.button);
  static final amount = of(PasTypeTokens.amount);
  static final mono = of(PasTypeTokens.mono);
  static final monoSmall = of(PasTypeTokens.monoSmall);
}

/// Whether the user asked the system to remove animations.
bool pasReduceMotion(BuildContext context) => MediaQuery.maybeDisableAnimationsOf(context) ?? false;
