import { LitElement } from 'lit';
import { defineOnce } from '../../internal/define.js';
import { base } from '../../internal/styles.js';
import type { ButtonSize, ButtonUiModel, ButtonVariant } from './models/buttonUiModel.js';
import { buttonLayout } from './primitives/buttonPrimitive.js';
import { buttonStyles } from './variants/button.styles.js';
import { buttonAction, buttonLink } from './variants/buttonVariants.js';

/**
 * Polymorphic action: renders a link when `href` is set, a button otherwise.
 * Form associated, so `type="submit"` submits the surrounding form.
 *
 * @fires click - native click
 */
export class PasButton extends LitElement {
  static formAssociated = true;
  static override shadowRootOptions = { ...LitElement.shadowRootOptions, delegatesFocus: true };
  static override properties = {
    variant: { reflect: true },
    size: { reflect: true },
    href: {},
    target: {},
    type: {},
    disabled: { type: Boolean, reflect: true },
    loading: { type: Boolean, reflect: true },
    full: { type: Boolean, reflect: true },
    label: {},
  };
  static override styles = [base, buttonLayout, buttonStyles];
  declare variant: ButtonVariant;
  declare size: ButtonSize;
  declare href: string | undefined;
  declare target: string | undefined;
  declare type: 'button' | 'submit' | 'reset';
  declare disabled: boolean;
  declare loading: boolean;
  declare full: boolean;
  /** Accessible name, for buttons that show only an icon. */
  declare label: string | undefined;
  private readonly internals: ElementInternals;

  constructor() {
    super();
    this.variant = 'primary';
    this.size = 'md';
    this.type = 'button';
    this.disabled = false;
    this.loading = false;
    this.full = false;
    this.internals = this.attachInternals();
  }

  private get model(): ButtonUiModel {
    const { label, disabled, loading, href, target } = this;
    return href ? { kind: 'link', href, target, label, disabled, loading } : { kind: 'button', label, disabled, loading };
  }

  private onClick(e: Event) {
    if (this.disabled || this.loading) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    const form = this.internals.form;
    if (!this.href && form) {
      if (this.type === 'submit') form.requestSubmit();
      if (this.type === 'reset') form.reset();
    }
  }

  override render() {
    const { model } = this;
    return model.kind === 'link' ? buttonLink(model, this.onClick) : buttonAction(model, this.onClick);
  }
}

defineOnce('pas-button', PasButton);
