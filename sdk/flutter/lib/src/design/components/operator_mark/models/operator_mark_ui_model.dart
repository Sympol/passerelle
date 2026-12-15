import 'package:flutter/foundation.dart';

/// The mobile money brands the system can draw.
enum PasOperatorBrand { mtnMomo, orangeMoney, wave, mpesa, airtelMoney, moovMoney }

/// The mark of an operator: its own logo, or Passerelle's neutral mark in its colour.
sealed class OperatorMarkUiModel {
  const OperatorMarkUiModel(this.brand);

  final PasOperatorBrand brand;

  /// The operator's logo tile (a trademark of its owner, see brand/NOTICE.md). Falls back to
  /// the neutral mark for brands without a logo.
  const factory OperatorMarkUiModel.logo(PasOperatorBrand brand) = LogoOperatorMarkUiModel;

  /// Passerelle's symbol tinted with the brand colour. [raised] draws it on the surface colour.
  const factory OperatorMarkUiModel.neutral(PasOperatorBrand brand, {bool raised}) = NeutralOperatorMarkUiModel;
}

@immutable
final class LogoOperatorMarkUiModel extends OperatorMarkUiModel {
  const LogoOperatorMarkUiModel(super.brand);
}

@immutable
final class NeutralOperatorMarkUiModel extends OperatorMarkUiModel {
  const NeutralOperatorMarkUiModel(super.brand, {this.raised = true});
  final bool raised;
}
