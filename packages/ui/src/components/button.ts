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
        border-radius: var(--shape);
        font: var(--pas-font-weight-semibold) var(--pas-font-size-body) / 1 var(--pas-font-family-sans);
        cursor: pointer;
        user-select: none;
        white-space: nowrap;
        position: relative;
        isolation: isolate;
        transition: border-radius var(--pas-duration-base) var(--pas-easing-out), transform var(--pas-duration-fast) var(--pas-easing-out);
      }
      /* Under the pointer, a quarter disc (the symbol's bank) grows from the minor corner and
         fills the button, while that corner crosses to the opposite side. 142% reaches the far corner. */
      .b::before {
        content: '';
        position: absolute;
        inset: 0;
        z-index: -1;
        border-radius: inherit;
        background: var(--fill);
        clip-path: circle(0 at var(--from));
        transition: clip-path var(--pas-duration-base) var(--pas-easing-out);
      }
      .b:focus-visible { outline: 2px solid var(--pas-color-focus); outline-offset: 3px; }
      :host([size='sm']) .b { height: var(--pas-size-control-sm); padding: 0 var(--pas-space-5); font-size: var(--pas-font-size-caption); }
      :host([size='lg']) .b { height: var(--pas-size-control-lg); padding: 0 var(--pas-space-7); font-size: var(--pas-font-size-lead); }
      :host([variant='primary']) .b { background: var(--pas-color-primary); color: var(--pas-color-on-primary); }
      /* The primary's minor corner is top left; every other variant mirrors it, bottom right. */
      :host { --fill: var(--pas-color-primary-hover); --from: 0 0; --shape: var(--pas-shape-button); --crossed: var(--pas-shape-button-secondary); --cross: calc(var(--pas-duration-slow) * 1.618); }
      :host(:not([variant='primary'])) { --fill: color-mix(in srgb, var(--pas-color-brand) 21%, transparent); --from: 100% 100%; --shape: var(--pas-shape-button-secondary); --crossed: var(--pas-shape-button); }
      :host([variant='secondary']) .b { background: var(--pas-color-secondary); color: var(--pas-color-on-secondary); }
      :host([variant='ghost']) .b { color: var(--pas-color-text); }
      :host([variant='glass']) .b {
        background: var(--pas-color-glass);
        color: var(--pas-color-text);
        backdrop-filter: blur(var(--pas-blur-glass)) saturate(1.4);
        -webkit-backdrop-filter: blur(var(--pas-blur-glass)) saturate(1.4);
        box-shadow: inset 0 0 0 1px var(--pas-color-glass-edge);
      }
      @media (hover: hover) and (pointer: fine) {
        .b:hover { border-radius: var(--crossed); transition-duration: var(--cross), var(--pas-duration-fast); }
        .b:hover::before { clip-path: circle(142% at var(--from)); transition-duration: var(--cross); }
      }
      .b:active { transform: scale(0.97); transition-duration: var(--cross), var(--pas-duration-instant); }
      .b:active::before { clip-path: circle(142% at var(--from)); transition-duration: var(--cross); }
      :host([disabled]), :host([loading]) { --crossed: var(--shape); }
      :host([disabled]) .b, :host([loading]) .b { cursor: default; opacity: 0.55; transform: none; }
      :host([disabled]) .b::before, :host([loading]) .b::before { content: none; }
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
