import 'dart:io';

import 'package:flutter/widgets.dart';
import 'package:passerelle/passerelle.dart';

/// Pays against the simulator started with `npx @nativia/passerelle dev` on your computer.
///
/// The Android emulator sees your computer at 10.0.2.2, the iOS simulator at localhost.
/// A real app sends createUrl to its own backend, which holds the secret key: here the
/// simulator's dev key stands in for that backend, which a real app must never do.
final host = Platform.isAndroid ? '10.0.2.2' : 'localhost';

final backend = HttpPaymentBackend(
  createUrl: Uri.parse('http://$host:8787/v1/payments'),
  passerelleUrl: Uri.parse('http://$host:8787/'),
  headers: () => {'Authorization': 'Bearer sk_test_passerelle'},
);

void main() => runApp(const ExampleApp());

class ExampleApp extends StatelessWidget {
  const ExampleApp({super.key});

  @override
  Widget build(BuildContext context) {
    return WidgetsApp(
      color: PasserelleColors.light.primary,
      debugShowCheckedModeBanner: false,
      pageRouteBuilder: <T>(settings, builder) =>
          PageRouteBuilder<T>(settings: settings, pageBuilder: (c, _, _) => builder(c)),
      home: const ShopScreen(),
    );
  }
}

class ShopScreen extends StatefulWidget {
  const ShopScreen({super.key});

  @override
  State<ShopScreen> createState() => _ShopScreenState();
}

class _ShopScreenState extends State<ShopScreen> {
  String _last = 'Numbers ending in 0000 succeed, 0001 lack funds. See `passerelle scenarios`.';

  Future<void> _pay() async {
    final result = await showPaymentSheet(
      context,
      checkout: const Checkout(amount: 15000, currency: 'XAF', merchant: 'Boutique Akwa', reference: 'CMD-1042'),
      backend: backend,
    );
    setState(() {
      _last = switch (result) {
        PaymentSucceeded(:final payment) => 'Paid: ${payment.id}',
        PaymentFailed(:final payment) => 'Failed: ${payment.failureCode}',
        PaymentExpired() => 'Expired',
        PaymentCancelled() => 'Cancelled',
      };
    });
  }

  @override
  Widget build(BuildContext context) {
    final c = PasserelleTheme.colorsOf(context);
    return ColoredBox(
      color: c.bg,
      child: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(PasSpace.s6),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const PasCrossing(CrossingUiModel.status(PasCrossingState.joined, accessibilityLabel: 'Passerelle')),
              const SizedBox(height: PasSpace.s7),
              PasText(TextUiModel.plain(_last, tone: PasTextTone.muted, align: PasTextAlign.center)),
              const SizedBox(height: PasSpace.s7),
              PasButton(const ButtonUiModel.primary('Pay 15 000 FCFA'), onClick: _pay),
            ],
          ),
        ),
      ),
    );
  }
}
