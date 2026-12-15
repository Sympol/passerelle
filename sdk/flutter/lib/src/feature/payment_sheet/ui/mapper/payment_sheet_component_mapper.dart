import '../../../../design/components/amount/models/amount_ui_model.dart';
import '../../../../design/components/badge/models/badge_ui_model.dart';
import '../../../../design/components/button/models/button_ui_model.dart';
import '../../../../design/components/crossing/models/crossing_ui_model.dart';
import '../../../../design/components/label/models/label_ui_model.dart';
import '../../../../design/components/operator_choice/models/operator_choice_ui_model.dart';
import '../../../../design/components/operator_mark/models/operator_mark_ui_model.dart';
import '../../../../design/components/phone_field/models/phone_field_ui_model.dart';
import '../../../../design/components/summary/models/summary_ui_model.dart';
import '../../../../design/components/text/models/text_ui_model.dart';
import '../../presentation/payment_sheet_ui_state.dart';

/// How the sheet draws operators: their own logos, or Passerelle's neutral marks.
enum PasserelleOperatorMarks { logos, neutral }

/// Feature UI models to design-system UI models. Pure functions, tested branch by branch.
extension SheetHeaderMapper on SheetHeaderUiModel {
  TextUiModel toCaption() => TextUiModel.plain(caption, style: PasTextStyle.caption, tone: PasTextTone.muted);
  TextUiModel toMerchant() => TextUiModel.plain(merchant, style: PasTextStyle.leadStrong, heading: true);
  AmountUiModel toAmount() =>
      AmountUiModel.display(figures: amountFigures, unit: amountUnit, accessibilityLabel: amountAccessibilityLabel);
}

extension SheetEntryMapper on SheetEntryUiState {
  LabelUiModel? toOperatorsLabel() => operatorsLabel == null ? null : LabelUiModel.field(operatorsLabel!);

  OperatorChoiceUiModel toOperatorChoice(PasserelleOperatorMarks marks) => OperatorChoiceUiModel.grid(
    options: [
      for (var i = 0; i < operators.length; i++)
        OperatorOptionUiModel(
          label: operators[i].name,
          mark: operators[i].brand.toMark(marks, selected: i == selectedOperator),
        ),
    ],
    selectedIndex: selectedOperator,
    enabled: !busy,
  );

  PhoneFieldUiModel toPhoneField() => PhoneFieldUiModel.national(
    label: phone.label,
    prefix: phone.prefix,
    digits: phone.digits,
    groups: phone.groups,
    accessibilityLabel: phone.accessibilityLabel,
    hint: phone.hint,
    error: phone.error,
    enabled: !busy,
  );

  ButtonUiModel toPayButton() => ButtonUiModel.primary(payLabel, enabled: canPay);
  ButtonUiModel toCancelButton() => ButtonUiModel.secondary(cancelLabel, enabled: !busy);
  TextUiModel toPinNotice() =>
      TextUiModel.plain(pinNotice, style: PasTextStyle.caption, tone: PasTextTone.muted, align: PasTextAlign.center);
}

extension SheetWaitingMapper on SheetWaitingUiState {
  CrossingUiModel toCrossing() => CrossingUiModel.status(PasCrossingState.waiting, accessibilityLabel: title);
  TextUiModel toTitle() =>
      TextUiModel.plain(title, style: PasTextStyle.title, align: PasTextAlign.center, announce: true);
  TextUiModel toInstructions() => TextUiModel.plain(instructions, tone: PasTextTone.muted, align: PasTextAlign.center);
  BadgeUiModel? toExpiry() => expiry == null ? null : BadgeUiModel.text(expiry!);
  TextUiModel? toOffline() => offline == null
      ? null
      : TextUiModel.plain(offline!, style: PasTextStyle.caption, tone: PasTextTone.muted, align: PasTextAlign.center);
  ButtonUiModel? toOpenOperatorButton() => openOperatorLabel == null ? null : ButtonUiModel.primary(openOperatorLabel!);
  ButtonUiModel toCheckAgainButton() => ButtonUiModel.secondary(checkAgainLabel);
  ButtonUiModel toCancelButton() => ButtonUiModel.quiet(cancelLabel);
}

extension SheetDoneMapper on SheetDoneUiState {
  CrossingUiModel toCrossing() => CrossingUiModel.status(switch (outcome) {
    SheetOutcome.paid => PasCrossingState.joined,
    SheetOutcome.failed => PasCrossingState.parted,
    SheetOutcome.expired => PasCrossingState.faded,
  }, accessibilityLabel: title);
  TextUiModel toTitle() =>
      TextUiModel.plain(title, style: PasTextStyle.title, align: PasTextAlign.center, announce: true);
  TextUiModel toDetail() => TextUiModel.plain(detail, tone: PasTextTone.muted, align: PasTextAlign.center);
  SummaryUiModel toSummary() => SummaryUiModel.receipt([
    for (final line in summary)
      SummaryRowUiModel(
        label: line.label,
        value: line.value,
        style: line.isNumber ? PasSummaryValue.number : PasSummaryValue.strong,
      ),
  ]);
  ButtonUiModel toPrimaryButton() => ButtonUiModel.primary(primaryLabel);
  ButtonUiModel? toCloseButton() => closeLabel == null ? null : ButtonUiModel.secondary(closeLabel!);
}

extension SheetOperatorBrandMapper on SheetOperatorBrand {
  PasOperatorBrand toBrand() => switch (this) {
    SheetOperatorBrand.mtnMomo => PasOperatorBrand.mtnMomo,
    SheetOperatorBrand.orangeMoney => PasOperatorBrand.orangeMoney,
    SheetOperatorBrand.wave => PasOperatorBrand.wave,
    SheetOperatorBrand.mpesa => PasOperatorBrand.mpesa,
    SheetOperatorBrand.airtelMoney => PasOperatorBrand.airtelMoney,
    SheetOperatorBrand.moovMoney => PasOperatorBrand.moovMoney,
  };

  OperatorMarkUiModel toMark(PasserelleOperatorMarks marks, {required bool selected}) => switch (marks) {
    PasserelleOperatorMarks.logos => OperatorMarkUiModel.logo(toBrand()),
    PasserelleOperatorMarks.neutral => OperatorMarkUiModel.neutral(toBrand(), raised: !selected),
  };
}
