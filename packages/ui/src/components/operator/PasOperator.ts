import { LitElement } from 'lit';
import { defineOnce } from '../../internal/define.js';
import { operatorInfo } from '../../internal/operators.js';
import { base, visuallyHidden } from '../../internal/styles.js';
import type { OperatorUiModel } from './models/operatorUiModel.js';
import { operatorLayout } from './primitives/operatorPrimitive.js';
import { operatorStyles } from './variants/operator.styles.js';
import { operatorLogo, operatorNeutral } from './variants/operatorVariants.js';

/**
 * An operator: its own logo, so customers recognise their payment method, and its name.
 * The logos are trademarks of their owners, outside the Apache licence (see brand/NOTICE.md).
 * `marks="neutral"` draws the Passerelle symbol in the operator's colour instead, as do
 * operators without a logo.
 */
export class PasOperator extends LitElement {
  static override properties = {
    operator: { reflect: true },
    compact: { type: Boolean, reflect: true },
    marks: { reflect: true },
  };
  static override styles = [base, visuallyHidden, operatorLayout, operatorStyles];
  declare operator: string;
  declare compact: boolean;
  declare marks: 'logos' | 'neutral';

  constructor() {
    super();
    this.operator = 'mtn_momo';
    this.compact = false;
    this.marks = 'logos';
  }

  private get model(): OperatorUiModel {
    const { name, color } = operatorInfo(this.operator);
    return { kind: this.marks === 'neutral' ? 'neutral' : 'logo', brand: this.operator, name, color, compact: this.compact };
  }

  override render() {
    const { model } = this;
    return model.kind === 'neutral' ? operatorNeutral(model) : operatorLogo(model);
  }
}

defineOnce('pas-operator', PasOperator);
