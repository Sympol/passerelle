import { defineOnce } from './internal/define.js';
import { PasAmount } from './components/amount/PasAmount.js';
import { PasCrossing } from './components/crossing/PasCrossing.js';
import { PasEnding } from './components/ending/PasEnding.js';
import { PasButton } from './components/button/PasButton.js';
import { PasCheckout } from './components/checkout/PasCheckout.js';
import { PasChoice } from './components/choice/PasChoice.js';
import { PasField } from './components/field/PasField.js';
import { PasIcon } from './components/icon.js';
import { PasLogo } from './components/logo.js';
import { PasOperator } from './components/operator/PasOperator.js';
import { PasSheet } from './components/sheet/PasSheet.js';
import { PasStat } from './components/stat/PasStat.js';
import { PasStatus } from './components/status/PasStatus.js';
import { PasSurface } from './components/surface/PasSurface.js';
import { PasText } from './components/text/PasText.js';
import { PasTransactionList } from './components/transactionList/PasTransactionList.js';

export const components = {
  'pas-amount': PasAmount,
  'pas-crossing': PasCrossing,
  'pas-ending': PasEnding,
  'pas-button': PasButton,
  'pas-checkout': PasCheckout,
  'pas-choice': PasChoice,
  'pas-field': PasField,
  'pas-icon': PasIcon,
  'pas-logo': PasLogo,
  'pas-operator': PasOperator,
  'pas-sheet': PasSheet,
  'pas-stat': PasStat,
  'pas-status': PasStatus,
  'pas-surface': PasSurface,
  'pas-text': PasText,
  'pas-transaction-list': PasTransactionList,
} as const;

/**
 * Every component registers itself when its module loads. This is kept for registries
 * other than the global one (scoped registries, tests).
 */
export function defineComponents(registry: CustomElementRegistry = customElements) {
  for (const [tag, ctor] of Object.entries(components)) defineOnce(tag, ctor, registry);
}

declare global {
  interface HTMLElementTagNameMap {
    'pas-amount': PasAmount;
    'pas-crossing': PasCrossing;
    'pas-ending': PasEnding;
    'pas-button': PasButton;
    'pas-checkout': PasCheckout;
    'pas-choice': PasChoice;
    'pas-field': PasField;
    'pas-icon': PasIcon;
    'pas-logo': PasLogo;
    'pas-operator': PasOperator;
    'pas-sheet': PasSheet;
    'pas-stat': PasStat;
    'pas-status': PasStatus;
    'pas-surface': PasSurface;
    'pas-text': PasText;
    'pas-transaction-list': PasTransactionList;
  }
}

export {
  PasAmount,
  PasCrossing,
  PasEnding,
  PasButton,
  PasCheckout,
  PasChoice,
  PasField,
  PasIcon,
  PasLogo,
  PasOperator,
  PasSheet,
  PasStat,
  PasStatus,
  PasSurface,
  PasText,
  PasTransactionList,
};
export type { CheckoutTransaction } from './components/checkout/checkoutMapper.js';
export type { ChoiceOption, ChoiceUiModel } from './components/choice/models/choiceUiModel.js';
export type { ListTransaction } from './components/transactionList/transactionListMapper.js';
export { formatAmount, currencyLabel, formatPhone } from './internal/format.js';
export { OPERATORS, operatorInfo, type OperatorInfo } from './internal/operators.js';
export { COPY, lang, type Lang } from './internal/i18n.js';
export { defineOnce } from './internal/define.js';
export { ENDINGS, type Ending, endingLabel } from './endings.js';
export { fitRows } from './fitRows.js';
