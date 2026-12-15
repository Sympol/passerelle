import { defineOnce } from './internal/define.js';
import { PasAmount } from './components/amount.js';
import { PasCrossing } from './components/crossing.js';
import { PasButton } from './components/button.js';
import { PasCheckout } from './components/checkout.js';
import { PasField } from './components/field.js';
import { PasIcon } from './components/icon.js';
import { PasLogo } from './components/logo.js';
import { PasOperator } from './components/operator.js';
import { PasSheet } from './components/sheet.js';
import { PasStat } from './components/stat.js';
import { PasStatus } from './components/status.js';
import { PasSurface } from './components/surface.js';
import { PasText } from './components/text.js';
import { PasTransactionList } from './components/transaction-list.js';

export const components = {
  'pas-amount': PasAmount,
  'pas-crossing': PasCrossing,
  'pas-button': PasButton,
  'pas-checkout': PasCheckout,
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
    'pas-button': PasButton;
    'pas-checkout': PasCheckout;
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
  PasButton,
  PasCheckout,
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
export type { CheckoutTransaction } from './components/checkout.js';
export type { ListTransaction } from './components/transaction-list.js';
export { formatAmount, currencyLabel, formatPhone } from './internal/format.js';
export { OPERATORS, operatorInfo, type OperatorInfo } from './internal/operators.js';
export { COPY, lang, type Lang } from './internal/i18n.js';
export { defineOnce } from './internal/define.js';
