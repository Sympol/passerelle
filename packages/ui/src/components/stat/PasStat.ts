import { LitElement } from 'lit';
import { defineOnce } from '../../internal/define.js';
import { base } from '../../internal/styles.js';
import type { StatUiModel, StatVariant } from './models/statUiModel.js';
import { statLayout } from './primitives/statPrimitive.js';
import { statStyles } from './variants/stat.styles.js';
import { statFigure } from './variants/statVariants.js';

/** A figure that answers one question ("How much came in today?"). Put the value in the slot. */
export class PasStat extends LitElement {
  static override properties = { label: {}, hint: {}, variant: { reflect: true } };
  static override styles = [base, statLayout, statStyles];
  declare label: string;
  declare hint: string | undefined;
  declare variant: StatVariant;

  constructor() {
    super();
    this.label = '';
    this.variant = 'plain';
  }

  private get model(): StatUiModel {
    return { kind: 'figure', label: this.label, hint: this.hint };
  }

  override render() {
    return statFigure(this.model);
  }
}

defineOnce('pas-stat', PasStat);
