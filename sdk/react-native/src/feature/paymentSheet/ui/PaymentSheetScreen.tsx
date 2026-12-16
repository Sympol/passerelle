import { View } from 'react-native';
import { PasAmount } from '../../../design/components/amount/PasAmount.js';
import { PasBadge } from '../../../design/components/badge/PasBadge.js';
import { PasButton } from '../../../design/components/button/PasButton.js';
import { PasCrossing } from '../../../design/components/crossing/PasCrossing.js';
import { PasLabel } from '../../../design/components/label/PasLabel.js';
import { PasOperatorChoice } from '../../../design/components/operatorChoice/PasOperatorChoice.js';
import { PasPhoneField } from '../../../design/components/phoneField/PasPhoneField.js';
import { PasSummary } from '../../../design/components/summary/PasSummary.js';
import { PasText } from '../../../design/components/text/PasText.js';
import { PasSheet, PasStepFade } from '../../../design/layout/PasSheet.js';
import { PasSpace } from '../../../design/tokens/tokens.generated.js';
import type { PaymentSheetEvent, PaymentSheetUiState, SheetDoneUiState, SheetEntryUiState, SheetHeaderUiModel, SheetWaitingUiState } from '../presentation/paymentSheetUiState.js';
import { mapDone, mapEntry, mapHeader, mapWaiting, type OperatorMarks } from './paymentSheetComponentMapper.js';

type OnEvent = (event: PaymentSheetEvent) => void;

export interface PaymentSheetScreenProps {
  state: PaymentSheetUiState;
  onEvent: OnEvent;
  marks?: OperatorMarks;
  /** Room to leave under the content, e.g. the home indicator. */
  bottomInset?: number;
}

/** The payment sheet, stateless: it lays out `state` and reports what the customer does. */
export function PaymentSheetScreen({ state, onEvent, marks = 'logos', bottomInset }: PaymentSheetScreenProps) {
  return (
    <PasSheet bottomInset={bottomInset}>
      <Header header={state.header} />
      <PasStepFade step={state.step}>
        {state.step === 'entry' && <Entry state={state} onEvent={onEvent} marks={marks} />}
        {state.step === 'waiting' && <Waiting state={state} onEvent={onEvent} />}
        {state.step === 'done' && <Done state={state} onEvent={onEvent} />}
      </PasStepFade>
    </PasSheet>
  );
}

const Gap = ({ size }: { size: keyof typeof PasSpace }) => <View style={{ height: PasSpace[size] }} />;

function Header({ header }: { header: SheetHeaderUiModel }) {
  const m = mapHeader(header);
  return (
    <View>
      <PasText model={m.caption} />
      <PasText model={m.merchant} />
      <Gap size="s5" />
      <PasAmount model={m.amount} />
      <Gap size="s6" />
    </View>
  );
}

function Entry({ state, onEvent, marks }: { state: SheetEntryUiState; onEvent: OnEvent; marks: OperatorMarks }) {
  const m = mapEntry(state, marks);
  return (
    <View>
      {m.operatorsLabel && (
        <>
          <PasLabel model={m.operatorsLabel} />
          <PasOperatorChoice model={m.operatorChoice} onOptionSelected={(index) => onEvent({ type: 'operatorSelected', index })} />
          <Gap size="s6" />
        </>
      )}
      <PasPhoneField model={m.phoneField} onValueChange={(digits) => onEvent({ type: 'numberChanged', digits })} onSubmit={() => onEvent({ type: 'payClicked' })} />
      <Gap size="s7" />
      <PasButton model={m.payButton} onPress={() => onEvent({ type: 'payClicked' })} />
      <Gap size="s4" />
      <PasButton model={m.cancelButton} onPress={() => onEvent({ type: 'closeClicked' })} />
      <Gap size="s6" />
      <PasText model={m.pinNotice} />
    </View>
  );
}

function Waiting({ state, onEvent }: { state: SheetWaitingUiState; onEvent: OnEvent }) {
  const m = mapWaiting(state);
  return (
    <View style={{ alignItems: 'center' }}>
      <PasCrossing model={m.crossing} />
      <Gap size="s6" />
      <PasText model={m.title} />
      <Gap size="s4" />
      <PasText model={m.instructions} />
      {m.expiry && (
        <>
          <Gap size="s5" />
          <PasBadge model={m.expiry} />
        </>
      )}
      {m.offline && (
        <>
          <Gap size="s4" />
          <PasText model={m.offline} />
        </>
      )}
      <Gap size="s7" />
      {m.openOperatorButton && (
        <>
          <PasButton model={m.openOperatorButton} onPress={() => onEvent({ type: 'openOperatorClicked' })} />
          <Gap size="s4" />
        </>
      )}
      <PasButton model={m.checkAgainButton} onPress={() => onEvent({ type: 'checkAgainClicked' })} />
      <Gap size="s4" />
      <PasButton model={m.cancelButton} onPress={() => onEvent({ type: 'closeClicked' })} />
    </View>
  );
}

function Done({ state, onEvent }: { state: SheetDoneUiState; onEvent: OnEvent }) {
  const m = mapDone(state);
  return (
    <View style={{ alignItems: 'center' }}>
      <PasCrossing model={m.crossing} />
      <Gap size="s6" />
      <PasText model={m.title} />
      <Gap size="s4" />
      <PasText model={m.detail} />
      <Gap size="s6" />
      <PasSummary model={m.summary} />
      <Gap size="s7" />
      <PasButton model={m.primaryButton} onPress={() => onEvent({ type: state.outcome === 'paid' ? 'closeClicked' : 'retryClicked' })} />
      {m.closeButton && (
        <>
          <Gap size="s4" />
          <PasButton model={m.closeButton} onPress={() => onEvent({ type: 'closeClicked' })} />
        </>
      )}
    </View>
  );
}
