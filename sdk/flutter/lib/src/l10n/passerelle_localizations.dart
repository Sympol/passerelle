import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'passerelle_localizations_en.dart';
import 'passerelle_localizations_fr.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of PasserelleLocalizations
/// returned by `PasserelleLocalizations.of(context)`.
///
/// Applications need to include `PasserelleLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'l10n/passerelle_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: PasserelleLocalizations.localizationsDelegates,
///   supportedLocales: PasserelleLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the PasserelleLocalizations.supportedLocales
/// property.
abstract class PasserelleLocalizations {
  PasserelleLocalizations(String locale)
    : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static PasserelleLocalizations of(BuildContext context) {
    return Localizations.of<PasserelleLocalizations>(
      context,
      PasserelleLocalizations,
    )!;
  }

  static const LocalizationsDelegate<PasserelleLocalizations> delegate =
      _PasserelleLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegates.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        ...GlobalMaterialLocalizations.delegates,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[
    Locale('en'),
    Locale('fr'),
  ];

  /// No description provided for @paying.
  ///
  /// In fr, this message translates to:
  /// **'Paiement à'**
  String get paying;

  /// No description provided for @payWith.
  ///
  /// In fr, this message translates to:
  /// **'Payer avec'**
  String get payWith;

  /// No description provided for @phoneLabel.
  ///
  /// In fr, this message translates to:
  /// **'Numéro mobile money'**
  String get phoneLabel;

  /// No description provided for @phoneHint.
  ///
  /// In fr, this message translates to:
  /// **'Le numéro qui recevra la demande'**
  String get phoneHint;

  /// No description provided for @phoneAccessibility.
  ///
  /// In fr, this message translates to:
  /// **'Numéro mobile money, indicatif +{callingCode}'**
  String phoneAccessibility(String callingCode);

  /// No description provided for @pay.
  ///
  /// In fr, this message translates to:
  /// **'Payer {total}'**
  String pay(String total);

  /// No description provided for @sending.
  ///
  /// In fr, this message translates to:
  /// **'Envoi de la demande…'**
  String get sending;

  /// No description provided for @cancel.
  ///
  /// In fr, this message translates to:
  /// **'Annuler'**
  String get cancel;

  /// No description provided for @close.
  ///
  /// In fr, this message translates to:
  /// **'Fermer'**
  String get close;

  /// No description provided for @retry.
  ///
  /// In fr, this message translates to:
  /// **'Réessayer'**
  String get retry;

  /// No description provided for @checkAgain.
  ///
  /// In fr, this message translates to:
  /// **'J’ai validé'**
  String get checkAgain;

  /// No description provided for @openOperator.
  ///
  /// In fr, this message translates to:
  /// **'Ouvrir {operator}'**
  String openOperator(String operator);

  /// No description provided for @expiresIn.
  ///
  /// In fr, this message translates to:
  /// **'Expire dans {time}'**
  String expiresIn(String time);

  /// No description provided for @offline.
  ///
  /// In fr, this message translates to:
  /// **'La connexion est lente. On continue de vérifier.'**
  String get offline;

  /// No description provided for @neverPin.
  ///
  /// In fr, this message translates to:
  /// **'Votre code secret se saisit uniquement sur votre téléphone, jamais dans cette application.'**
  String get neverPin;

  /// No description provided for @errorGeneric.
  ///
  /// In fr, this message translates to:
  /// **'La demande n’a pas pu partir. Vérifiez le numéro et réessayez.'**
  String get errorGeneric;

  /// No description provided for @statusPending.
  ///
  /// In fr, this message translates to:
  /// **'Validez le paiement sur votre téléphone'**
  String get statusPending;

  /// No description provided for @statusSucceeded.
  ///
  /// In fr, this message translates to:
  /// **'Paiement reçu'**
  String get statusSucceeded;

  /// No description provided for @statusFailed.
  ///
  /// In fr, this message translates to:
  /// **'Le paiement n’a pas abouti'**
  String get statusFailed;

  /// No description provided for @statusExpired.
  ///
  /// In fr, this message translates to:
  /// **'La demande a expiré'**
  String get statusExpired;

  /// No description provided for @statusUnconfirmed.
  ///
  /// In fr, this message translates to:
  /// **'Confirmation en attente'**
  String get statusUnconfirmed;

  /// No description provided for @detailSucceeded.
  ///
  /// In fr, this message translates to:
  /// **'Vous pouvez fermer cet écran. Un reçu arrive.'**
  String get detailSucceeded;

  /// No description provided for @detailFailed.
  ///
  /// In fr, this message translates to:
  /// **'Aucun argent n’a été débité. Vous pouvez réessayer.'**
  String get detailFailed;

  /// No description provided for @detailExpired.
  ///
  /// In fr, this message translates to:
  /// **'Aucun argent n’a été débité. Envoyez une nouvelle demande quand vous êtes prêt.'**
  String get detailExpired;

  /// No description provided for @detailUnconfirmed.
  ///
  /// In fr, this message translates to:
  /// **'Nous attendons la confirmation de l’opérateur. Ne payez pas une seconde fois : le marchand sera prévenu dès qu’elle arrive.'**
  String get detailUnconfirmed;

  /// No description provided for @failureInsufficientFunds.
  ///
  /// In fr, this message translates to:
  /// **'Le solde est insuffisant.'**
  String get failureInsufficientFunds;

  /// No description provided for @failureRejectedByUser.
  ///
  /// In fr, this message translates to:
  /// **'Le paiement a été refusé sur le téléphone.'**
  String get failureRejectedByUser;

  /// No description provided for @failureInvalidAccount.
  ///
  /// In fr, this message translates to:
  /// **'Ce numéro n’a pas de compte mobile money.'**
  String get failureInvalidAccount;

  /// No description provided for @failureLimitExceeded.
  ///
  /// In fr, this message translates to:
  /// **'Un plafond journalier ou par paiement est atteint.'**
  String get failureLimitExceeded;

  /// No description provided for @instructionsMtnMomo.
  ///
  /// In fr, this message translates to:
  /// **'Une demande MoMo arrive sur le {phone}. Validez-la avec votre code secret MoMo.'**
  String instructionsMtnMomo(String phone);

  /// No description provided for @instructionsOrangeMoney.
  ///
  /// In fr, this message translates to:
  /// **'Terminez le paiement sur la page Orange Money, en suivant ses étapes.'**
  String get instructionsOrangeMoney;

  /// No description provided for @instructionsWave.
  ///
  /// In fr, this message translates to:
  /// **'Ouvrez l’application Wave pour valider le paiement.'**
  String get instructionsWave;

  /// No description provided for @instructionsMpesa.
  ///
  /// In fr, this message translates to:
  /// **'Une fenêtre M-Pesa s’affiche sur le {phone}. Saisissez-y votre code M-Pesa.'**
  String instructionsMpesa(String phone);

  /// No description provided for @instructionsDefault.
  ///
  /// In fr, this message translates to:
  /// **'Une demande de paiement arrive sur le {phone}. Validez-la sur le téléphone.'**
  String instructionsDefault(String phone);

  /// No description provided for @reference.
  ///
  /// In fr, this message translates to:
  /// **'Référence'**
  String get reference;

  /// No description provided for @summaryOperator.
  ///
  /// In fr, this message translates to:
  /// **'Opérateur'**
  String get summaryOperator;

  /// No description provided for @summaryNumber.
  ///
  /// In fr, this message translates to:
  /// **'Numéro'**
  String get summaryNumber;
}

class _PasserelleLocalizationsDelegate
    extends LocalizationsDelegate<PasserelleLocalizations> {
  const _PasserelleLocalizationsDelegate();

  @override
  Future<PasserelleLocalizations> load(Locale locale) {
    return SynchronousFuture<PasserelleLocalizations>(
      lookupPasserelleLocalizations(locale),
    );
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['en', 'fr'].contains(locale.languageCode);

  @override
  bool shouldReload(_PasserelleLocalizationsDelegate old) => false;
}

PasserelleLocalizations lookupPasserelleLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'en':
      return PasserelleLocalizationsEn();
    case 'fr':
      return PasserelleLocalizationsFr();
  }

  throw FlutterError(
    'PasserelleLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
