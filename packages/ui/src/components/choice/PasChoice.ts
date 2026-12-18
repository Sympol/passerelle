import { LitElement, nothing } from 'lit';
import { defineOnce } from '../../internal/define.js';
import { base } from '../../internal/styles.js';
import type { ChoiceUiModel } from './models/choiceUiModel.js';
import { choiceLayout } from './primitives/choicePrimitive.js';
import { choiceStyles } from './variants/choice.styles.js';
import { choiceIcons, choiceNamed } from './variants/choiceVariants.js';

/**
 * One choice among a few, for a page that shows something different for each. Give it a `model`,
 * and one icon per option in the slot named after the option's value. Past about a dozen options,
 * use `pas-field` around a select.
 *
 * @fires pas-choose - the visitor picked another option; `detail.value` says which
 */
export class PasChoice extends LitElement {
  static override shadowRootOptions = { ...LitElement.shadowRootOptions, delegatesFocus: true };
  static override properties = { model: { attribute: false } };
  static override styles = [base, choiceLayout, choiceStyles];
  declare model: ChoiceUiModel | undefined;

  /** Focus goes to the chosen option, as a Tab into the group does: the arrow keys move from there. */
  override focus(options?: FocusOptions) {
    const input = this.renderRoot.querySelector<HTMLInputElement>('input:checked') ?? this.renderRoot.querySelector('input');
    if (input) input.focus(options);
    else super.focus(options);
  }

  private onChange(e: Event) {
    const { value } = e.target as HTMLInputElement;
    this.dispatchEvent(new CustomEvent('pas-choose', { detail: { value }, bubbles: true, composed: true }));
  }

  override render() {
    const { model } = this;
    if (!model) return nothing;
    return model.kind === 'named' ? choiceNamed(model, this.onChange) : choiceIcons(model, this.onChange);
  }
}

defineOnce('pas-choice', PasChoice);
