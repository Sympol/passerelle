// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'passerelle_localizations.dart';

// ignore_for_file: type=lint

/// The translations for French (`fr`).
class PasserelleLocalizationsFr extends PasserelleLocalizations {
  PasserelleLocalizationsFr([String locale = 'fr']) : super(locale);

  @override
  String get paying => 'Paiement à';

  @override
  String get payWith => 'Payer avec';

  @override
  String get phoneLabel => 'Numéro mobile money';

  @override
  String get phoneHint => 'Le numéro qui recevra la demande';

  @override
  String phoneAccessibility(String callingCode) {
    return 'Numéro mobile money, indicatif +$callingCode';
  }

  @override
  String pay(String total) {
    return 'Payer $total';
  }

  @override
  String get sending => 'Envoi de la demande…';

  @override
  String get cancel => 'Annuler';

  @override
  String get close => 'Fermer';

  @override
  String get retry => 'Réessayer';

  @override
  String get checkAgain => 'J’ai validé';

  @override
  String openOperator(String operator) {
    return 'Ouvrir $operator';
  }

  @override
  String expiresIn(String time) {
    return 'Expire dans $time';
  }

  @override
  String get offline => 'La connexion est lente. On continue de vérifier.';

  @override
  String get neverPin =>
      'Votre code secret se saisit uniquement sur votre téléphone, jamais dans cette application.';

  @override
  String get errorGeneric =>
      'La demande n’a pas pu partir. Vérifiez le numéro et réessayez.';

  @override
  String get statusPending => 'Validez le paiement sur votre téléphone';

  @override
  String get statusSucceeded => 'Paiement reçu';

  @override
  String get statusFailed => 'Le paiement n’a pas abouti';

  @override
  String get statusExpired => 'La demande a expiré';

  @override
  String get statusUnconfirmed => 'Confirmation en attente';

  @override
  String get detailSucceeded => 'Vous pouvez fermer cet écran. Un reçu arrive.';

  @override
  String get detailFailed =>
      'Aucun argent n’a été débité. Vous pouvez réessayer.';

  @override
  String get detailExpired =>
      'Aucun argent n’a été débité. Envoyez une nouvelle demande quand vous êtes prêt.';

  @override
  String get detailUnconfirmed =>
      'Nous attendons la confirmation de l’opérateur. Ne payez pas une seconde fois : le marchand sera prévenu dès qu’elle arrive.';

  @override
  String get failureInsufficientFunds => 'Le solde est insuffisant.';

  @override
  String get failureRejectedByUser =>
      'Le paiement a été refusé sur le téléphone.';

  @override
  String get failureInvalidAccount =>
      'Ce numéro n’a pas de compte mobile money.';

  @override
  String get failureLimitExceeded =>
      'Un plafond journalier ou par paiement est atteint.';

  @override
  String instructionsMtnMomo(String phone) {
    return 'Une demande MoMo arrive sur le $phone. Validez-la avec votre code secret MoMo.';
  }

  @override
  String get instructionsOrangeMoney =>
      'Terminez le paiement sur la page Orange Money, en suivant ses étapes.';

  @override
  String get instructionsWave =>
      'Ouvrez l’application Wave pour valider le paiement.';

  @override
  String instructionsMpesa(String phone) {
    return 'Une fenêtre M-Pesa s’affiche sur le $phone. Saisissez-y votre code M-Pesa.';
  }

  @override
  String instructionsDefault(String phone) {
    return 'Une demande de paiement arrive sur le $phone. Validez-la sur le téléphone.';
  }

  @override
  String get reference => 'Référence';

  @override
  String get summaryOperator => 'Opérateur';

  @override
  String get summaryNumber => 'Numéro';
}
