import 'package:flutter/widgets.dart';

import '../../../backend.dart';
import '../../../design/foundation/pas_theme.dart';
import '../../../design/layout/pas_sheet.dart';
import '../../../design/tokens/pas_tokens.g.dart';
import '../../../l10n/passerelle_localizations.dart';
import '../../../payment.dart';
import '../presentation/payment_sheet_controller.dart';
import '../presentation/payment_sheet_presenter.dart';
import '../presentation/payment_sheet_ui_state.dart';
import 'mapper/payment_sheet_component_mapper.dart';
import 'payment_sheet_screen.dart';

/// Shows the payment sheet over your screen and completes with how it ended.
///
/// ```dart
/// final result = await showPaymentSheet(
///   context,
///   checkout: const Checkout(amount: 15000, currency: 'XAF', merchant: 'Boutique Akwa', reference: 'CMD-1042'),
///   backend: HttpPaymentBackend(createUrl: Uri.parse('https://shop.example/api/pay'), passerelleUrl: Uri.parse('https://pay.example/')),
/// );
/// ```
///
/// Confirm the order on your server from the signed webhook, not from this result: the result
/// tells the app what to show, the webhook tells your backend what happened.
Future<PaymentResult> showPaymentSheet(
  BuildContext context, {
  required Checkout checkout,
  required PaymentBackend backend,
  Future<void> Function(Uri url)? onOpenUrl,
  PasserelleOperatorMarks marks = PasserelleOperatorMarks.logos,
  PasserelleColors? colors,
}) async {
  final controller = PaymentSheetController(checkout: checkout, backend: backend);
  final result = await showPasSheet<PaymentResult>(
    context,
    barrierLabel: passerelleStringsOf(context).cancel,
    colors: colors,
    builder: (context) => PaymentSheet(
      controller: controller,
      onResult: (r) => Navigator.of(context).pop(r),
      onOpenUrl: onOpenUrl,
      marks: marks,
    ),
  );
  final payment = controller.payment;
  controller.dispose();
  return result ?? PaymentCancelled(payment);
}

/// The sheet's text: French for a French locale, English otherwise.
PasserelleLocalizations passerelleStringsOf(BuildContext context) {
  final lang =
      Localizations.maybeLocaleOf(context)?.languageCode ??
      WidgetsBinding.instance.platformDispatcher.locale.languageCode;
  return lookupPasserelleLocalizations(Locale(lang == 'fr' ? 'fr' : 'en'));
}

/// The payment sheet bound to a [PaymentSheetController]: it follows the controller and turns
/// what the customer does into controller calls and a [PaymentResult]. Place it yourself, or use
/// [showPaymentSheet].
class PaymentSheet extends StatelessWidget {
  const PaymentSheet({
    super.key,
    required this.controller,
    required this.onResult,
    this.onOpenUrl,
    this.marks = PasserelleOperatorMarks.logos,
  });

  final PaymentSheetController controller;
  final ValueChanged<PaymentResult> onResult;

  /// Opens the operator's page or app (Wave, Orange Money), e.g. with url_launcher. Without it
  /// the sheet does not offer the button.
  final Future<void> Function(Uri url)? onOpenUrl;
  final PasserelleOperatorMarks marks;

  @override
  Widget build(BuildContext context) {
    final strings = passerelleStringsOf(context);
    return PasserelleTheme(
      colors: PasserelleTheme.colorsOf(context),
      child: ListenableBuilder(
        listenable: controller,
        builder: (context, _) {
          final state = presentPaymentSheet(
            controller.state,
            controller.checkout,
            strings,
            canOpenOperator: onOpenUrl != null,
          );
          return PaymentSheetScreen(state: state, onEvent: _handle, marks: marks);
        },
      ),
    );
  }

  void _handle(PaymentSheetEvent event) {
    switch (event) {
      case OperatorSelected(:final index):
        controller.selectOperator(controller.checkout.operators[index]);
      case NumberChanged(:final digits):
        controller.typeNumber(digits);
      case PayClicked():
        controller.pay();
      case CancelClicked():
        controller.stop();
        onResult(PaymentCancelled(controller.payment));
      case OpenOperatorClicked():
        final url = controller.payment?.redirectUrl;
        if (url != null) onOpenUrl?.call(Uri.parse(url));
      case CheckAgainClicked():
        controller.refreshNow();
      case RetryClicked():
        controller.retry();
      case CloseClicked():
        final p = controller.payment;
        onResult(switch (p?.status) {
          PaymentStatus.succeeded => PaymentSucceeded(p!),
          PaymentStatus.expired => PaymentExpired(p!),
          PaymentStatus.failed => PaymentFailed(p!),
          _ => PaymentCancelled(p),
        });
    }
  }
}
