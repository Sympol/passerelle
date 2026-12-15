import 'dart:io';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:passerelle/passerelle.dart';

import 'fake_backend.dart';
import 'support.dart';

/// Pictures of every step of the sheet, light and dark, French and English, written to
/// screenshots/. Run: flutter test --update-goldens test/sheet_screenshots_test.dart
const checkout = Checkout(
  amount: 15000,
  currency: 'XAF',
  merchant: 'Boutique Akwa',
  reference: 'CMD-1042',
);

class _Screen extends StatelessWidget {
  const _Screen({
    required this.controller,
    required this.dark,
    required this.locale,
  });

  final PaymentSheetController controller;
  final bool dark;
  final Locale locale;

  @override
  Widget build(BuildContext context) {
    final colors = dark ? PasserelleColors.dark : PasserelleColors.light;
    // Screenshots show the symbol at rest: no breathing, so every platform captures the same frame.
    return MediaQuery(
      data: MediaQueryData.fromView(
        View.of(context),
      ).copyWith(disableAnimations: true),
      child: Directionality(
        textDirection: TextDirection.ltr,
        child: Localizations(
          locale: locale,
          delegates: const [DefaultWidgetsLocalizations.delegate],
          child: PasserelleTheme(
            colors: colors,
            child: ColoredBox(
              color: Color.alphaBlend(colors.scrim, colors.bg),
              child: Align(
                alignment: Alignment.bottomCenter,
                child: Padding(
                  padding: const EdgeInsets.only(top: 34),
                  child: PaymentSheet(controller: controller, onResult: (_) {}),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

void main() {
  setUpAll(loadFonts);

  Future<void> shoot(
    WidgetTester tester,
    String name,
    Future<void> Function(PaymentSheetController c) setup, {
    bool dark = false,
    Locale locale = const Locale('fr'),
    Checkout checkout = checkout,
    FakeBackend? backend,
  }) async {
    tester.view.physicalSize = const Size(390 * 2, 844 * 2);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    final c = PaymentSheetController(
      checkout: checkout,
      backend: backend ?? FakeBackend(),
      now: () => DateTime.utc(2026, 12, 15, 9),
      firstPoll: const Duration(hours: 1),
    );
    addTearDown(c.dispose);
    await tester.runAsync(() async {
      for (final op in Operator.values.take(5)) {
        final bytes = await File('assets/brand/${op.id}.png').readAsBytes();
        await precacheImage(MemoryImage(bytes), tester.binding.rootElement!);
      }
    });
    await tester.pumpWidget(_Screen(controller: c, dark: dark, locale: locale));
    await setup(c);
    await tester.runAsync(
      () => Future<void>.delayed(const Duration(milliseconds: 300)),
    );
    await tester.pump(const Duration(seconds: 2));
    await tester.pump(const Duration(seconds: 2));
    await expectLater(
      find.byType(_Screen),
      matchesGoldenFile('../screenshots/$name.png'),
    );
    // Let a pending status poll run out once the controller stops.
    c.stop();
    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(hours: 2));
  }

  final waiting = payment(
    PaymentStatus.pending,
    expiresAt: DateTime.utc(2026, 12, 15, 9, 3, 57),
  );

  testWidgets(
    'choose',
    (t) => shoot(
      t,
      'choose',
      (c) async {},
      checkout: const Checkout(
        amount: 15000,
        currency: 'XAF',
        merchant: 'Boutique Akwa',
        reference: 'CMD-1042',
        operators: [
          Operator.mtnMomo,
          Operator.orangeMoney,
          Operator.wave,
          Operator.mpesa,
        ],
      ),
    ).then((_) {}),
  );

  testWidgets(
    'filled',
    (t) => shoot(t, 'filled', (c) async => c.typeNumber('670000000')),
  );

  testWidgets(
    'waiting',
    (t) => shoot(t, 'waiting', (c) async {
      c.typeNumber('670000000');
      c.pay();
    }, backend: FakeBackend(created: waiting)),
  );

  testWidgets(
    'unconfirmed',
    (t) => shoot(t, 'unconfirmed', (c) async {
      c.typeNumber('670000000');
      c.pay();
    }, backend: FakeBackend(created: payment(PaymentStatus.unconfirmed))),
  );

  testWidgets(
    'paid',
    (t) => shoot(t, 'paid', (c) async {
      c.typeNumber('670000000');
      c.pay();
    }, backend: FakeBackend(created: payment(PaymentStatus.succeeded))),
  );

  testWidgets(
    'failed',
    (t) => shoot(
      t,
      'failed',
      (c) async {
        c.typeNumber('670000000');
        c.pay();
      },
      backend: FakeBackend(
        created: payment(
          PaymentStatus.failed,
          failureCode: 'insufficient_funds',
        ),
      ),
    ),
  );

  testWidgets(
    'error',
    (t) => shoot(t, 'error', (c) async {
      c.typeNumber('690000000');
      c.pay();
    }, backend: FakeBackend(created: const PaymentException('HTTP 502'))),
  );

  testWidgets(
    'dark',
    (t) => shoot(
      t,
      'dark',
      (c) async {
        c.selectOperator(Operator.mpesa);
      },
      dark: true,
      checkout: const Checkout(
        amount: 15000,
        currency: 'XAF',
        merchant: 'Boutique Akwa',
        operators: [
          Operator.mtnMomo,
          Operator.orangeMoney,
          Operator.wave,
          Operator.mpesa,
        ],
      ),
    ),
  );

  testWidgets(
    'english kenya',
    (t) => shoot(
      t,
      'english-kenya',
      (c) async {
        c.typeNumber('712345678');
        c.selectOperator(Operator.mpesa);
      },
      locale: const Locale('en'),
      checkout: const Checkout(
        amount: 150000,
        currency: 'KES',
        merchant: 'Duka la Mama',
        country: Country.kenya,
      ),
    ),
  );
}
