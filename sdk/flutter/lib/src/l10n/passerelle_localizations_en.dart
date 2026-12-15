// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'passerelle_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class PasserelleLocalizationsEn extends PasserelleLocalizations {
  PasserelleLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get paying => 'Paying';

  @override
  String get payWith => 'Pay with';

  @override
  String get phoneLabel => 'Mobile money number';

  @override
  String get phoneHint => 'The number that will receive the request';

  @override
  String phoneAccessibility(String callingCode) {
    return 'Mobile money number, calling code +$callingCode';
  }

  @override
  String pay(String total) {
    return 'Pay $total';
  }

  @override
  String get sending => 'Sending the request…';

  @override
  String get cancel => 'Cancel';

  @override
  String get close => 'Close';

  @override
  String get retry => 'Try again';

  @override
  String get checkAgain => 'I approved it';

  @override
  String openOperator(String operator) {
    return 'Open $operator';
  }

  @override
  String expiresIn(String time) {
    return 'Expires in $time';
  }

  @override
  String get offline => 'Connection is slow. We keep checking.';

  @override
  String get neverPin =>
      'Your PIN is typed on your phone only, never in this app.';

  @override
  String get errorGeneric =>
      'The request could not be sent. Check the number and try again.';

  @override
  String get statusPending => 'Confirm the payment on your phone';

  @override
  String get statusSucceeded => 'Payment received';

  @override
  String get statusFailed => 'The payment did not go through';

  @override
  String get statusExpired => 'The request expired';

  @override
  String get statusUnconfirmed => 'Awaiting confirmation';

  @override
  String get detailSucceeded =>
      'You can close this screen. A receipt is on its way.';

  @override
  String get detailFailed => 'No money was taken. You can try again.';

  @override
  String get detailExpired =>
      'No money was taken. Send a new request when you are ready.';

  @override
  String get detailUnconfirmed =>
      'We are waiting for the operator to confirm. Do not pay again: the merchant will be told as soon as it arrives.';

  @override
  String get failureInsufficientFunds => 'The balance is too low.';

  @override
  String get failureRejectedByUser => 'The payment was refused on the phone.';

  @override
  String get failureInvalidAccount =>
      'This number has no mobile money account.';

  @override
  String get failureLimitExceeded =>
      'A daily or per payment limit was reached.';

  @override
  String instructionsMtnMomo(String phone) {
    return 'A MoMo request is arriving on $phone. Approve it with your MoMo PIN.';
  }

  @override
  String get instructionsOrangeMoney =>
      'Finish the payment on the Orange Money page, following its steps.';

  @override
  String get instructionsWave => 'Open the Wave app to approve the payment.';

  @override
  String instructionsMpesa(String phone) {
    return 'An M-Pesa prompt appears on $phone. Enter your M-Pesa PIN there.';
  }

  @override
  String instructionsDefault(String phone) {
    return 'A payment request is arriving on $phone. Approve it on the phone.';
  }

  @override
  String get reference => 'Reference';

  @override
  String get summaryOperator => 'Operator';

  @override
  String get summaryNumber => 'Number';
}
