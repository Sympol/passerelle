import 'package:flutter/widgets.dart';

import '../../../design/components/amount/pas_amount.dart';
import '../../../design/components/badge/pas_badge.dart';
import '../../../design/components/button/pas_button.dart';
import '../../../design/components/crossing/pas_crossing.dart';
import '../../../design/components/label/pas_label.dart';
import '../../../design/components/operator_choice/pas_operator_choice.dart';
import '../../../design/components/phone_field/pas_phone_field.dart';
import '../../../design/components/summary/pas_summary.dart';
import '../../../design/components/text/pas_text.dart';
import '../../../design/layout/pas_sheet.dart';
import '../../../design/tokens/pas_tokens.g.dart';
import '../presentation/payment_sheet_ui_state.dart';
import 'mapper/payment_sheet_component_mapper.dart';

/// The payment sheet, stateless: it lays out [state] and reports what the customer does.
class PaymentSheetScreen extends StatelessWidget {
  const PaymentSheetScreen({
    super.key,
    required this.state,
    required this.onEvent,
    this.marks = PasserelleOperatorMarks.logos,
  });

  final PaymentSheetUiState state;
  final ValueChanged<PaymentSheetEvent> onEvent;
  final PasserelleOperatorMarks marks;

  @override
  Widget build(BuildContext context) {
    final s = state;
    return PasSheet(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _Header(s.header),
          const SizedBox(height: PasSpace.s6),
          PasStepSwitcher(
            stepKey: s.runtimeType,
            child: switch (s) {
              SheetEntryUiState() => _Entry(s, onEvent, marks),
              SheetWaitingUiState() => _Waiting(s, onEvent),
              SheetDoneUiState() => _Done(s, onEvent),
            },
          ),
        ],
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header(this.header);

  final SheetHeaderUiModel header;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      PasText(header.toCaption()),
      PasText(header.toMerchant()),
      const SizedBox(height: PasSpace.s5),
      PasAmount(header.toAmount()),
    ],
  );
}

class _Entry extends StatelessWidget {
  const _Entry(this.state, this.onEvent, this.marks);

  final SheetEntryUiState state;
  final ValueChanged<PaymentSheetEvent> onEvent;
  final PasserelleOperatorMarks marks;

  @override
  Widget build(BuildContext context) {
    final operatorsLabel = state.toOperatorsLabel();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (operatorsLabel != null) ...[
          PasLabel(operatorsLabel),
          PasOperatorChoice(state.toOperatorChoice(marks), onOptionSelected: (i) => onEvent(OperatorSelected(i))),
          const SizedBox(height: PasSpace.s6),
        ],
        PasPhoneField(
          state.toPhoneField(),
          onValueChange: (digits) => onEvent(NumberChanged(digits)),
          onSubmit: () => onEvent(const PayClicked()),
        ),
        const SizedBox(height: PasSpace.s7),
        PasButton(state.toPayButton(), onClick: () => onEvent(const PayClicked())),
        const SizedBox(height: PasSpace.s4),
        PasButton(state.toCancelButton(), onClick: () => onEvent(const CancelClicked())),
        const SizedBox(height: PasSpace.s6),
        PasText(state.toPinNotice()),
      ],
    );
  }
}

class _Waiting extends StatelessWidget {
  const _Waiting(this.state, this.onEvent);

  final SheetWaitingUiState state;
  final ValueChanged<PaymentSheetEvent> onEvent;

  @override
  Widget build(BuildContext context) {
    final expiry = state.toExpiry();
    final offline = state.toOffline();
    final open = state.toOpenOperatorButton();
    return Column(
      children: [
        PasCrossing(state.toCrossing()),
        const SizedBox(height: PasSpace.s6),
        PasText(state.toTitle()),
        const SizedBox(height: PasSpace.s4),
        PasText(state.toInstructions()),
        if (expiry != null) ...[const SizedBox(height: PasSpace.s5), PasBadge(expiry)],
        if (offline != null) ...[const SizedBox(height: PasSpace.s4), PasText(offline)],
        const SizedBox(height: PasSpace.s7),
        if (open != null) ...[
          PasButton(open, onClick: () => onEvent(const OpenOperatorClicked())),
          const SizedBox(height: PasSpace.s4),
        ],
        PasButton(state.toCheckAgainButton(), onClick: () => onEvent(const CheckAgainClicked())),
        const SizedBox(height: PasSpace.s4),
        PasButton(state.toCancelButton(), onClick: () => onEvent(const CancelClicked())),
      ],
    );
  }
}

class _Done extends StatelessWidget {
  const _Done(this.state, this.onEvent);

  final SheetDoneUiState state;
  final ValueChanged<PaymentSheetEvent> onEvent;

  @override
  Widget build(BuildContext context) {
    final close = state.toCloseButton();
    return Column(
      children: [
        PasCrossing(state.toCrossing()),
        const SizedBox(height: PasSpace.s6),
        PasText(state.toTitle()),
        const SizedBox(height: PasSpace.s4),
        PasText(state.toDetail()),
        const SizedBox(height: PasSpace.s6),
        PasSummary(state.toSummary()),
        const SizedBox(height: PasSpace.s7),
        PasButton(
          state.toPrimaryButton(),
          onClick: () => onEvent(state.outcome == SheetOutcome.paid ? const CloseClicked() : const RetryClicked()),
        ),
        if (close != null) ...[
          const SizedBox(height: PasSpace.s4),
          PasButton(close, onClick: () => onEvent(const CloseClicked())),
        ],
      ],
    );
  }
}
