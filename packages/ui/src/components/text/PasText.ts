import { LitElement } from 'lit';
import { defineOnce } from '../../internal/define.js';
import { base, numeric } from '../../internal/styles.js';
import type { TextTag, TextTone, TextUiModel, TextVariant, TextWeight } from './models/textUiModel.js';
import { textLayout } from './primitives/textPrimitive.js';
import { textStyles } from './variants/text.styles.js';
import { textPlain } from './variants/textVariants.js';

/**
 * Polymorphic typography. `variant` decides how it looks, `as` decides what it is for
 * assistive technology and SEO. A title can be an h1 on one page and an h3 on another.
 *
 * @example <pas-text variant="display-m" as="h1">Accept mobile money</pas-text>
 */
export class PasText extends LitElement {
  static override properties = {
    variant: { reflect: true },
    as: {},
    tone: { reflect: true },
    weight: { reflect: true },
    numeric: { type: Boolean, reflect: true },
  };
  static override styles = [base, numeric, textLayout, textStyles];
  declare variant: TextVariant;
  declare as: TextTag;
  declare tone: TextTone;
  declare weight: TextWeight | undefined;
  declare numeric: boolean;

  constructor() {
    super();
    this.variant = 'body';
    this.as = 'span';
    this.tone = 'default';
    this.numeric = false;
  }

  private get model(): TextUiModel {
    return { kind: 'plain', tag: this.as, variant: this.variant, numeric: this.numeric };
  }

  override render() {
    return textPlain(this.model);
  }
}

defineOnce('pas-text', PasText);
