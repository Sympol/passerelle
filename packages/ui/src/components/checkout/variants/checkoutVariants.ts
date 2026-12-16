import { html } from 'lit';
import type { CheckoutUiModel } from '../models/checkoutUiModel.js';
import { checkoutPrimitive } from '../primitives/checkoutPrimitive.js';
import '../../amount/PasAmount.js';
import '../../button/PasButton.js';
import '../../crossing/PasCrossing.js';
import '../../operator/PasOperator.js';

export const checkoutPayment = (model: CheckoutUiModel, onResend: () => void) =>
  checkoutPrimitive({
    ...model,
    operator: html`<pas-operator operator=${model.operator} marks=${model.marks}></pas-operator>`,
    crossing: html`<pas-crossing state=${model.crossing.state} label=${model.crossing.label}></pas-crossing>`,
    amount: html`<pas-amount size="display-m" .value=${model.amount} currency=${model.currency}></pas-amount>`,
    resend: model.resendLabel ? html`<pas-button variant="ghost" full @click=${onResend}>${model.resendLabel}</pas-button>` : undefined,
  });
