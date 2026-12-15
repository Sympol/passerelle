import { css, html, LitElement } from 'lit';
import { defineOnce } from '../internal/define.js';
import { base } from '../internal/styles.js';
import './button.js';
import './icon.js';

/**
 * A glass panel over the page, built on the native `<dialog>`: focus trapping, Escape, the
 * top layer and the inert background come from the browser. Glass is justified here because
 * the content behind stays visible and keeps moving.
 *
 * @slot - content
 * @slot heading - replaces the default heading (the `label`)
 * @fires pas-close - when it closes (Escape, scrim, close button or `close()`)
 */
export class PasSheet extends LitElement {
  static override properties = {
    open: { type: Boolean, reflect: true },
    side: { reflect: true },
    label: {},
    closeLabel: { attribute: 'close-label' },
  };
  declare open: boolean;
  declare side: 'right' | 'bottom' | 'center';
  /** Heading of the panel, also its accessible name. */
  declare label: string;
  declare closeLabel: string;

  constructor() {
    super();
    this.open = false;
    this.side = 'right';
    this.label = '';
    this.closeLabel = 'Close';
  }

  static override styles = [
    base,
    css`
      :host { display: contents; }
      dialog {
        position: fixed;
        margin: 0;
        padding: var(--pas-space-6) var(--pas-space-7) var(--pas-space-7);
        max-width: none;
        max-height: none;
        border: 0;
        color: var(--pas-color-text);
        background: var(--pas-color-glass);
        backdrop-filter: blur(var(--pas-blur-glass)) saturate(1.5);
        -webkit-backdrop-filter: blur(var(--pas-blur-glass)) saturate(1.5);
        box-shadow: inset 0 0 0 1px var(--pas-color-glass-edge), var(--pas-shadow-overlay);
        overflow: auto;
        overscroll-behavior: contain;
        opacity: 0;
        transition:
          transform var(--pas-duration-slow) var(--pas-easing-out),
          opacity var(--pas-duration-slow) var(--pas-easing-out),
          overlay var(--pas-duration-slow) allow-discrete,
          display var(--pas-duration-slow) allow-discrete;
      }
      @starting-style { dialog[open] { opacity: 0; } }
      dialog::backdrop { background: var(--pas-color-scrim); opacity: 0; transition: opacity var(--pas-duration-slow) var(--pas-easing-out), overlay var(--pas-duration-slow) allow-discrete, display var(--pas-duration-slow) allow-discrete; }
      dialog[open]::backdrop { opacity: 1; }
      @starting-style { dialog[open]::backdrop { opacity: 0; } }

      :host([side='right']) dialog { inset: var(--pas-space-5) var(--pas-space-5) var(--pas-space-5) auto; width: min(var(--pas-size-sheet), calc(100vw - 2 * var(--pas-space-5))); height: auto; border-radius: var(--pas-radius-sheet); transform: translateX(var(--pas-space-8)); }
      @starting-style { :host([side='right']) dialog[open] { transform: translateX(var(--pas-space-8)); } }
      :host([side='bottom']) dialog { inset: auto 0 0 0; width: 100%; max-height: 89vh; border-radius: var(--pas-radius-sheet) var(--pas-radius-sheet) 0 0; transform: translateY(var(--pas-space-8)); }
      @starting-style { :host([side='bottom']) dialog[open] { transform: translateY(var(--pas-space-8)); } }
      :host([side='center']) dialog { inset: 0; margin: auto; width: min(var(--pas-size-sheet), calc(100vw - 2 * var(--pas-space-5))); height: fit-content; max-height: calc(100vh - 2 * var(--pas-space-5)); border-radius: var(--pas-radius-sheet); transform: scale(0.98); }
      @starting-style { :host([side='center']) dialog[open] { transform: scale(0.98); } }

      /* After the side rules, and as specific, so the open state wins. */
      :host([side]) dialog[open] { opacity: 1; transform: none; }

      header { display: flex; align-items: center; justify-content: space-between; gap: var(--pas-space-5); margin-bottom: var(--pas-space-6); }
      h2 { margin: 0; font-size: var(--pas-font-size-title); font-weight: var(--pas-font-weight-semibold); line-height: var(--pas-font-line-height-snug); }
      @supports not (backdrop-filter: blur(1px)) { dialog { background: var(--pas-color-surface); } }
    `,
  ];

  private get dialog() {
    return this.renderRoot.querySelector('dialog');
  }

  override updated(changed: Map<string, unknown>) {
    if (!changed.has('open')) return;
    const d = this.dialog;
    if (!d) return;
    if (this.open && !d.open) {
      d.showModal();
      (this.renderRoot.querySelector('.close') as HTMLElement | null)?.focus();
    } else if (!this.open && d.open) d.close();
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.dispatchEvent(new CustomEvent('pas-close', { bubbles: true, composed: true }));
  }

  private onCancel(e: Event) {
    e.preventDefault();
    this.close();
  }

  /** A click on the dialog box itself, outside its content, is a click on the scrim. */
  private onClick(e: MouseEvent) {
    const d = this.dialog;
    if (!d || e.target !== d) return;
    const r = d.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) this.close();
  }

  override render() {
    return html`<dialog part="panel" aria-labelledby="heading" @cancel=${this.onCancel} @close=${() => this.open && this.close()} @click=${this.onClick}>
      <header>
        <h2 id="heading"><slot name="heading">${this.label}</slot></h2>
        <pas-button class="close" variant="ghost" size="sm" label=${this.closeLabel} @click=${() => this.close()}><pas-icon name="close"></pas-icon></pas-button>
      </header>
      <slot></slot>
    </dialog>`;
  }
}

defineOnce('pas-sheet', PasSheet);
