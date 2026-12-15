import { css, html, LitElement, nothing } from 'lit';
import { defineOnce } from '../internal/define.js';
import { base } from '../internal/styles.js';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'glass';
export type ButtonSize = 'sm' | 'md' | 'lg';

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

  static override styles = [
    base,
    css`
      :host { display: inline-flex; }
      :host([full]) { display: flex; }
      .b {
        all: unset;
        box-sizing: border-box;
        flex: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: var(--pas-space-4);
        height: var(--pas-size-control-md);
        padding: 0 var(--pas-space-6);
        border-radius: var(--pas-shape-button);
        font: var(--pas-font-weight-semibold) var(--pas-font-size-body) / 1 var(--pas-font-family-sans);
        cursor: pointer;
        user-select: none;
        white-space: nowrap;
        transition:
          background-color var(--pas-duration-fast) var(--pas-easing-out),
          transform var(--pas-duration-fast) var(--pas-easing-out),
          box-shadow var(--pas-duration-fast) var(--pas-easing-out);
      }
      .b:focus-visible { outline: 2px solid var(--pas-color-focus); outline-offset: 3px; }
      .b:active { transform: scale(0.98); }
      :host([size='sm']) .b { height: var(--pas-size-control-sm); padding: 0 var(--pas-space-5); font-size: var(--pas-font-size-caption); }
      :host([size='lg']) .b { height: var(--pas-size-control-lg); padding: 0 var(--pas-space-7); font-size: var(--pas-font-size-lead); }
      :host([variant='primary']) .b { background: var(--pas-color-primary); color: var(--pas-color-on-primary); }
      :host([variant='primary']) .b:hover { background: var(--pas-color-primary-hover); }
      /* The primary's minor corner is top left; every other variant mirrors it, bottom right. */
      :host(:not([variant='primary'])) .b { border-radius: var(--pas-shape-button-secondary); }
      :host([variant='secondary']) .b { background: var(--pas-color-secondary); color: var(--pas-color-on-secondary); }
      :host([variant='secondary']) .b:hover { background: var(--pas-color-line-strong); }
      :host([variant='ghost']) .b { color: var(--pas-color-text); }
      :host([variant='ghost']) .b:hover { background: var(--pas-color-surface-sunken); }
      :host([variant='glass']) .b {
        background: var(--pas-color-glass);
        color: var(--pas-color-text);
        backdrop-filter: blur(var(--pas-blur-glass)) saturate(1.4);
        -webkit-backdrop-filter: blur(var(--pas-blur-glass)) saturate(1.4);
        box-shadow: inset 0 0 0 1px var(--pas-color-glass-edge);
      }
      :host([disabled]) .b, :host([loading]) .b { cursor: default; opacity: 0.55; transform: none; }
      .spinner { width: 1em; height: 1em; border-radius: 50%; border: 2px solid currentColor; border-right-color: transparent; animation: spin var(--pas-duration-crossing) linear infinite; }
      @keyframes spin { to { transform: rotate(1turn); } }
      ::slotted(svg) { width: 1.1em; height: 1.1em; }
    `,
  ];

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
    const content = html`${this.loading ? html`<span class="spinner" aria-hidden="true"></span>` : nothing}<slot name="start"></slot><slot></slot><slot name="end"></slot>`;
    if (this.href) {
      return html`<a class="b" part="control" aria-label=${this.label ?? nothing} href=${this.href} target=${this.target ?? nothing} rel=${this.target === '_blank' ? 'noopener' : nothing} aria-disabled=${this.disabled ? 'true' : nothing} @click=${this.onClick}>${content}</a>`;
    }
    return html`<button class="b" part="control" type="button" aria-label=${this.label ?? nothing} ?disabled=${this.disabled} aria-busy=${this.loading ? 'true' : nothing} @click=${this.onClick}>${content}</button>`;
  }
}

defineOnce('pas-button', PasButton);
