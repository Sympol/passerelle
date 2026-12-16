import { LitElement } from 'lit';
import { defineOnce } from '../../internal/define.js';
import { currencyLabel, formatAmount } from '../../internal/format.js';
import { base, numeric } from '../../internal/styles.js';
import type { AmountSize, AmountUiModel } from './models/amountUiModel.js';
import { amountLayout } from './primitives/amountPrimitive.js';
import { amountStyles } from './variants/amount.styles.js';
import { amountDisplay } from './variants/amountVariants.js';

/** A money amount: tabular figures, the currency smaller beside it. Amounts are in the smallest unit. */
export class PasAmount extends LitElement {
  static override properties = {
    value: { type: Number },
    currency: {},
    locale: {},
    size: { reflect: true },
  };
  static override styles = [base, numeric, amountLayout, amountStyles];
  declare value: number;
  declare currency: string;
  declare locale: string;
  declare size: AmountSize;

  constructor() {
    super();
    this.value = 0;
    this.currency = 'XAF';
    this.locale = 'fr-FR';
    this.size = 'body';
  }

  private get model(): AmountUiModel {
    const figures = formatAmount(this.value, this.currency, this.locale);
    const unit = currencyLabel(this.currency);
    return { kind: 'display', figures, unit, label: `${figures} ${unit}` };
  }

  override render() {
    return amountDisplay(this.model);
  }
}

defineOnce('pas-amount', PasAmount);
