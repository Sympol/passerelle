import 'package:flutter/foundation.dart';

/// Everything the payment sheet shows, already worded and formatted. The screen only lays it out.
@immutable
class SheetHeaderUiModel {
  const SheetHeaderUiModel({
    required this.caption,
    required this.merchant,
    required this.amountFigures,
    required this.amountUnit,
    required this.amountAccessibilityLabel,
  });

  final String caption;
  final String merchant;
  final String amountFigures;
  final String amountUnit;
  final String amountAccessibilityLabel;
}

/// Brands the sheet can show, in the sheet's own words.
enum SheetOperatorBrand { mtnMomo, orangeMoney, wave, mpesa, airtelMoney, moovMoney }

@immutable
class SheetOperatorUiModel {
  const SheetOperatorUiModel({required this.name, required this.brand});

  final String name;
  final SheetOperatorBrand brand;
}

@immutable
class SheetPhoneUiModel {
  const SheetPhoneUiModel({
    required this.label,
    required this.prefix,
    required this.digits,
    required this.groups,
    required this.hint,
    required this.accessibilityLabel,
    this.error,
  });

  final String label;
  final String prefix;
  final String digits;
  final List<int> groups;
  final String hint;
  final String accessibilityLabel;
  final String? error;
}

enum SheetOutcome { paid, failed, expired }

@immutable
class SheetSummaryLineUiModel {
  const SheetSummaryLineUiModel({required this.label, required this.value, this.isNumber = false});

  final String label;
  final String value;
  final bool isNumber;
}

sealed class PaymentSheetUiState {
  const PaymentSheetUiState(this.header);
  final SheetHeaderUiModel header;
}

/// The customer chooses the operator and types the number.
final class SheetEntryUiState extends PaymentSheetUiState {
  const SheetEntryUiState({
    required SheetHeaderUiModel header,
    required this.operatorsLabel,
    required this.operators,
    required this.selectedOperator,
    required this.phone,
    required this.payLabel,
    required this.canPay,
    required this.cancelLabel,
    required this.busy,
    required this.pinNotice,
  }) : super(header);

  /// Null when there is only one operator: nothing to choose.
  final String? operatorsLabel;
  final List<SheetOperatorUiModel> operators;
  final int? selectedOperator;
  final SheetPhoneUiModel phone;
  final String payLabel;
  final bool canPay;
  final String cancelLabel;

  /// The request is on its way: nothing can be changed.
  final bool busy;
  final String pinNotice;
}

/// The customer confirms on their phone.
final class SheetWaitingUiState extends PaymentSheetUiState {
  const SheetWaitingUiState({
    required SheetHeaderUiModel header,
    required this.title,
    required this.instructions,
    required this.expiry,
    required this.offline,
    required this.openOperatorLabel,
    required this.checkAgainLabel,
    required this.cancelLabel,
  }) : super(header);

  final String title;
  final String instructions;
  final String? expiry;
  final String? offline;

  /// Set when the operator needs its own page or app (Wave, Orange Money).
  final String? openOperatorLabel;
  final String checkAgainLabel;
  final String cancelLabel;
}

/// Paid, failed or expired.
final class SheetDoneUiState extends PaymentSheetUiState {
  const SheetDoneUiState({
    required SheetHeaderUiModel header,
    required this.outcome,
    required this.title,
    required this.detail,
    required this.summary,
    required this.primaryLabel,
    required this.closeLabel,
  }) : super(header);

  final SheetOutcome outcome;
  final String title;
  final String detail;
  final List<SheetSummaryLineUiModel> summary;

  /// "Close" when paid, "Try again" otherwise.
  final String primaryLabel;

  /// The second button, "Close", when the primary one is "Try again".
  final String? closeLabel;
}

/// What the customer did on the sheet.
sealed class PaymentSheetEvent {
  const PaymentSheetEvent();
}

final class OperatorSelected extends PaymentSheetEvent {
  const OperatorSelected(this.index);
  final int index;
}

final class NumberChanged extends PaymentSheetEvent {
  const NumberChanged(this.digits);
  final String digits;
}

final class PayClicked extends PaymentSheetEvent {
  const PayClicked();
}

final class CancelClicked extends PaymentSheetEvent {
  const CancelClicked();
}

final class OpenOperatorClicked extends PaymentSheetEvent {
  const OpenOperatorClicked();
}

final class CheckAgainClicked extends PaymentSheetEvent {
  const CheckAgainClicked();
}

final class RetryClicked extends PaymentSheetEvent {
  const RetryClicked();
}

final class CloseClicked extends PaymentSheetEvent {
  const CloseClicked();
}
