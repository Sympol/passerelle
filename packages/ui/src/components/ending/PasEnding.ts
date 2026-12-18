import { LitElement, nothing } from 'lit';
import { ENDINGS } from '../../endings.js';
import { defineOnce } from '../../internal/define.js';
import { base } from '../../internal/styles.js';
import type { EndingUiModel } from './models/endingUiModel.js';
import { endingLayout } from './primitives/endingPrimitive.js';
import { endingStyles } from './variants/ending.styles.js';
import { endingMark } from './variants/endingVariants.js';

/**
 * One ending of the simulator, drawn small above its 4 digits: the line of the home page's dial,
 * in the colour of how it ends. It is the face of an outcome tile in the simulator and the playground.
 *
 * @example <pas-choice …><pas-ending slot="0004" suffix="0004"></pas-ending></pas-choice>
 */
export class PasEnding extends LitElement {
  static override properties = { suffix: { reflect: true }, tone: { reflect: true } };
  static override styles = [base, endingLayout, endingStyles];
  declare suffix: string;
  /** Set from the ending, for the styles. */
  declare tone: string | undefined;

  constructor() {
    super();
    this.suffix = '0000';
  }

  private get model(): EndingUiModel | undefined {
    const ending = ENDINGS[this.suffix];
    return ending && { kind: 'mark', suffix: this.suffix, ending };
  }

  override willUpdate() {
    this.tone = ENDINGS[this.suffix]?.tone;
  }

  override render() {
    const model = this.model;
    return model ? endingMark(model) : nothing;
  }
}

defineOnce('pas-ending', PasEnding);
