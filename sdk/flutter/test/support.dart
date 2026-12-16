import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:passerelle/passerelle.dart';

/// Loads Lexend and Martian Mono from the package's files: tests do not load package fonts.
Future<void> loadFonts() async {
  Future<ByteData> file(String name) async => ByteData.sublistView(await File('fonts/$name').readAsBytes());
  final lexend = FontLoader('packages/passerelle/Lexend');
  for (final w in ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    lexend.addFont(file('Lexend-$w.ttf'));
  }
  final mono = FontLoader('packages/passerelle/MartianMono');
  for (final w in ['Regular', 'Medium']) {
    mono.addFont(file('MartianMono-$w.ttf'));
  }
  await Future.wait([lexend.load(), mono.load()]);
}

/// Decodes the operator logos ahead of the frame, so goldens never catch them half loaded.
Future<void> precacheLogos(WidgetTester tester) => tester.runAsync(() async {
  for (final name in ['mtn_momo', 'orange_money', 'wave', 'mpesa', 'airtel_money', 'moov_money']) {
    final bytes = await File('assets/brand/$name.png').readAsBytes();
    await precacheImage(MemoryImage(bytes), tester.binding.rootElement!);
    await precacheImage(AssetImage('assets/brand/$name.png', package: 'passerelle'), tester.binding.rootElement!);
  }
});

/// A screen of the given logical size, in a locale and a theme, with an optional text scale.
class TestScreen extends StatelessWidget {
  const TestScreen({
    super.key,
    required this.child,
    this.dark = false,
    this.locale = const Locale('fr'),
    this.textScale = 1,
  });

  final Widget child;
  final bool dark;
  final Locale locale;
  final double textScale;

  @override
  Widget build(BuildContext context) => MediaQuery(
    data: MediaQuery.of(context).copyWith(textScaler: TextScaler.linear(textScale)),
    child: Directionality(
      textDirection: TextDirection.ltr,
      child: Localizations(
        locale: locale,
        delegates: const [DefaultWidgetsLocalizations.delegate],
        child: PasserelleTheme(colors: dark ? PasserelleColors.dark : PasserelleColors.light, child: child),
      ),
    ),
  );
}
