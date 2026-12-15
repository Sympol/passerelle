import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:passerelle/passerelle.dart';

import 'support.dart';

/// Every public component and variant on one page, light, dark and at text scale 1.5, written
/// to screenshots/. Run: flutter test --update-goldens test/component_gallery_test.dart
class Gallery extends StatelessWidget {
  const Gallery({super.key});

  static const brands = PasOperatorBrand.values;
  static const names = {
    PasOperatorBrand.mtnMomo: 'MTN MoMo',
    PasOperatorBrand.orangeMoney: 'Orange Money',
    PasOperatorBrand.wave: 'Wave',
  };

  @override
  Widget build(BuildContext context) {
    final c = PasserelleTheme.colorsOf(context);
    Widget section(String title, List<Widget> children) => Padding(
      padding: const EdgeInsets.only(bottom: PasSpace.s6),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          PasText(TextUiModel.plain(title, style: PasTextStyle.label, tone: PasTextTone.muted)),
          const SizedBox(height: PasSpace.s4),
          ...children,
        ],
      ),
    );
    const gap = SizedBox(height: PasSpace.s4);
    return ColoredBox(
      color: c.surface,
      child: Padding(
        padding: const EdgeInsets.all(PasSpace.s6),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            section('PasText', [
              const PasText(TextUiModel.plain('Title', style: PasTextStyle.title)),
              const PasText(TextUiModel.plain('Lead strong', style: PasTextStyle.leadStrong)),
              const PasText(TextUiModel.plain('Body, muted', tone: PasTextTone.muted)),
              const PasText(
                TextUiModel.plain(
                  'Caption in danger',
                  style: PasTextStyle.caption,
                  tone: PasTextTone.danger,
                  emphasis: true,
                ),
              ),
              const PasText(TextUiModel.plain('CMD-1042', style: PasTextStyle.mono)),
            ]),
            section('PasAmount', [
              const PasAmount(
                AmountUiModel.display(figures: '15\u202F000', unit: 'FCFA', accessibilityLabel: '15 000 FCFA'),
              ),
            ]),
            section('PasButton', [
              PasButton(const ButtonUiModel.primary('Primary'), onClick: () {}),
              gap,
              PasButton(const ButtonUiModel.primary('Primary disabled', enabled: false), onClick: () {}),
              gap,
              PasButton(const ButtonUiModel.secondary('Secondary'), onClick: () {}),
              Center(child: PasButton(const ButtonUiModel.quiet('Quiet'), onClick: () {})),
            ]),
            section('PasLabel', [
              const PasLabel(LabelUiModel.field('Idle')),
              const PasLabel(LabelUiModel.field('Focused', state: PasFieldState.focused)),
              const PasLabel(LabelUiModel.field('Error', state: PasFieldState.error)),
            ]),
            section('PasPhoneField', [
              PasPhoneField(
                const PhoneFieldUiModel.national(
                  label: 'Number',
                  prefix: '+237',
                  digits: '670000000',
                  groups: [1, 2, 2, 2, 2],
                  accessibilityLabel: 'Number',
                  hint: 'Hint',
                ),
                onValueChange: (_) {},
              ),
              gap,
              PasPhoneField(
                const PhoneFieldUiModel.national(
                  label: 'Number',
                  prefix: '+254',
                  digits: '',
                  groups: [3, 3, 3],
                  accessibilityLabel: 'Number',
                  error: 'Error message',
                ),
                onValueChange: (_) {},
              ),
            ]),
            section('PasOperatorChoice, PasOperatorMark', [
              PasOperatorChoice(
                OperatorChoiceUiModel.grid(
                  options: [
                    for (final b in brands.take(3))
                      OperatorOptionUiModel(label: names[b]!, mark: OperatorMarkUiModel.logo(b)),
                  ],
                  selectedIndex: 1,
                ),
                onOptionSelected: (_) {},
              ),
              gap,
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  for (final b in brands) PasOperatorMark(OperatorMarkUiModel.logo(b)),
                  for (final b in brands.take(3)) PasOperatorMark(OperatorMarkUiModel.neutral(b)),
                ],
              ),
            ]),
            section('PasCrossing, PasBadge', [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  for (final s in PasCrossingState.values)
                    SizedBox(width: 70, child: PasCrossing(CrossingUiModel.status(s, accessibilityLabel: s.name))),
                ],
              ),
              gap,
              const Wrap(
                spacing: PasSpace.s4,
                children: [
                  PasBadge(BadgeUiModel.text('3:57')),
                  PasBadge(BadgeUiModel.text('Paid', tone: PasBadgeTone.success)),
                  PasBadge(BadgeUiModel.text('Failed', tone: PasBadgeTone.danger)),
                ],
              ),
            ]),
            section('PasSummary', [
              const PasSummary(
                SummaryUiModel.receipt([
                  SummaryRowUiModel(label: 'Reference', value: 'CMD-1042', style: PasSummaryValue.number),
                  SummaryRowUiModel(label: 'Operator', value: 'MTN MoMo'),
                ]),
              ),
            ]),
          ],
        ),
      ),
    );
  }
}

void main() {
  setUpAll(loadFonts);

  for (final (name, dark, scale) in [('light', false, 1.0), ('dark', true, 1.0), ('text-1.5', false, 1.5)]) {
    testWidgets('components $name', (tester) async {
      tester.view.physicalSize = Size(430 * 2, (scale > 1 ? 2100 : 1640) * 2);
      tester.view.devicePixelRatio = 2;
      addTearDown(tester.view.reset);
      await precacheLogos(tester);
      await tester.pumpWidget(TestScreen(dark: dark, textScale: scale, child: const Gallery()));
      await tester.pump(const Duration(seconds: 2));
      await expectLater(find.byType(Gallery), matchesGoldenFile('../screenshots/components-$name.png'));
    });
  }
}
