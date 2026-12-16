import type { AmountUiModel } from '../../../design/components/amount/models/amountUiModel.js';
import type { BadgeUiModel } from '../../../design/components/badge/models/badgeUiModel.js';
import type { ButtonUiModel } from '../../../design/components/button/models/buttonUiModel.js';
import type { CrossingUiModel } from '../../../design/components/crossing/models/crossingUiModel.js';
import type { LabelUiModel } from '../../../design/components/label/models/labelUiModel.js';
import type { OperatorChoiceUiModel } from '../../../design/components/operatorChoice/models/operatorChoiceUiModel.js';
import type { OperatorMarkUiModel } from '../../../design/components/operatorMark/models/operatorMarkUiModel.js';
import type { PhoneFieldUiModel } from '../../../design/components/phoneField/models/phoneFieldUiModel.js';
import type { SummaryUiModel } from '../../../design/components/summary/models/summaryUiModel.js';
import type { TextUiModel } from '../../../design/components/text/models/textUiModel.js';
import type { SheetDoneUiState, SheetEntryUiState, SheetHeaderUiModel, SheetOperatorUiModel, SheetWaitingUiState } from '../presentation/paymentSheetUiState.js';

/** How the sheet draws operators: their own logos, or Passerelle's neutral marks. */
export type OperatorMarks = 'logos' | 'neutral';

// Feature UI models to design-system UI models. Pure functions, tested branch by branch.

const centred = (text: string, style: TextUiModel['style'] = 'body'): TextUiModel => ({ kind: 'plain', text, style, tone: 'muted', align: 'center' });
const title = (text: string): TextUiModel => ({ kind: 'plain', text, style: 'title', align: 'center', announce: true });

export function mapHeader(h: SheetHeaderUiModel): { caption: TextUiModel; merchant: TextUiModel; amount: AmountUiModel } {
  return {
    caption: { kind: 'plain', text: h.caption, style: 'caption', tone: 'muted' },
    merchant: { kind: 'plain', text: h.merchant, style: 'leadStrong', heading: true },
    amount: { kind: 'display', figures: h.amountFigures, unit: h.amountUnit, accessibilityLabel: h.amountAccessibilityLabel },
  };
}

function mark(op: SheetOperatorUiModel, marks: OperatorMarks, selected: boolean): OperatorMarkUiModel {
  return marks === 'logos' ? { kind: 'logo', brand: op.brand } : { kind: 'neutral', brand: op.brand, raised: !selected };
}

export function mapEntry(
  s: SheetEntryUiState,
  marks: OperatorMarks,
): {
  operatorsLabel: LabelUiModel | null;
  operatorChoice: OperatorChoiceUiModel;
  phoneField: PhoneFieldUiModel;
  payButton: ButtonUiModel;
  cancelButton: ButtonUiModel;
  pinNotice: TextUiModel;
} {
  return {
    operatorsLabel: s.operatorsLabel === null ? null : { kind: 'field', text: s.operatorsLabel },
    operatorChoice: {
      kind: 'grid',
      options: s.operators.map((op, i) => ({ label: op.name, mark: mark(op, marks, i === s.selectedOperator) })),
      selectedIndex: s.selectedOperator,
      enabled: !s.busy,
    },
    phoneField: { kind: 'national', ...s.phone, enabled: !s.busy },
    payButton: { kind: 'primary', label: s.payLabel, enabled: s.canPay },
    cancelButton: { kind: 'secondary', label: s.cancelLabel, enabled: !s.busy },
    pinNotice: centred(s.pinNotice, 'caption'),
  };
}

export function mapWaiting(s: SheetWaitingUiState): {
  crossing: CrossingUiModel;
  title: TextUiModel;
  instructions: TextUiModel;
  expiry: BadgeUiModel | null;
  offline: TextUiModel | null;
  openOperatorButton: ButtonUiModel | null;
  checkAgainButton: ButtonUiModel;
  cancelButton: ButtonUiModel;
} {
  return {
    crossing: { kind: 'status', state: 'waiting', accessibilityLabel: s.title },
    title: title(s.title),
    instructions: centred(s.instructions),
    expiry: s.expiry === null ? null : { kind: 'text', text: s.expiry },
    offline: s.offline === null ? null : centred(s.offline, 'caption'),
    openOperatorButton: s.openOperatorLabel === null ? null : { kind: 'primary', label: s.openOperatorLabel },
    checkAgainButton: { kind: 'secondary', label: s.checkAgainLabel },
    cancelButton: { kind: 'quiet', label: s.cancelLabel },
  };
}

export function mapDone(s: SheetDoneUiState): {
  crossing: CrossingUiModel;
  title: TextUiModel;
  detail: TextUiModel;
  summary: SummaryUiModel;
  primaryButton: ButtonUiModel;
  closeButton: ButtonUiModel | null;
} {
  return {
    crossing: { kind: 'status', state: ({ paid: 'joined', failed: 'parted', expired: 'faded' } as const)[s.outcome], accessibilityLabel: s.title },
    title: title(s.title),
    detail: centred(s.detail),
    summary: { kind: 'receipt', rows: s.summary.map((l) => ({ label: l.label, value: l.value, style: l.isNumber ? 'number' : 'strong' })) },
    primaryButton: { kind: 'primary', label: s.primaryLabel },
    closeButton: s.closeLabel === null ? null : { kind: 'secondary', label: s.closeLabel },
  };
}
