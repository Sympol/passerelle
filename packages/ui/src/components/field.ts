import { css, html, LitElement } from 'lit';
import { defineOnce } from '../internal/define.js';
import { base } from '../internal/styles.js';

let uid = 0;

/**
 * Label, hint and error around a native control. Keeping the native input means autofill,
 * keyboards and form submission work everywhere, including on low-end phones.
 *
 * The label and the hint are created in the light DOM, next to the control, because ARIA
 * references (`for`, `aria-describedby`) cannot cross a shadow root.
 *
 * @example <pas-field label="Phone" hint="International format"><input type="tel" name="phone"></pas-field>
 */
export class PasField extends LitElement {
  static override properties = { label: {}, hint: {}, error: { reflect: true } };
  declare label: string;
  declare hint: string | undefined;
  declare error: string | undefined;
  private readonly uid = `pas-field-${++uid}`;
  private labelEl: HTMLLabelElement | null = null;
  private descEl: HTMLSpanElement | null = null;

  constructor() {
    super();
    this.label = '';
  }

  static override styles = [
    base,
    css`
      :host { display: grid; gap: var(--pas-space-3); }
      ::slotted(label) { font-size: var(--pas-font-size-caption); font-weight: var(--pas-font-weight-semibold); color: var(--pas-color-text); }
      ::slotted([slot='description']) { font-size: var(--pas-font-size-caption); color: var(--pas-color-text-muted); }
      :host([error]) ::slotted([slot='description']) { color: var(--pas-color-danger); font-weight: var(--pas-font-weight-medium); }
      ::slotted(input), ::slotted(select), ::slotted(textarea) {
        box-sizing: border-box;
        width: 100%;
        min-width: 0;
        height: var(--pas-size-control-md);
        padding: 0 var(--pas-space-5);
        border-radius: var(--pas-radius-input);
        border: 1px solid var(--pas-color-control-border);
        background: var(--pas-color-surface);
        color: var(--pas-color-text);
        font: var(--pas-font-weight-regular) var(--pas-font-size-body) / 1.2 var(--pas-font-family-sans);
        transition: border-color var(--pas-duration-fast) var(--pas-easing-out), box-shadow var(--pas-duration-fast) var(--pas-easing-out);
      }
      ::slotted(:focus-visible) { outline: none; border-color: var(--pas-color-focus); box-shadow: 0 0 0 3px var(--pas-color-info-surface); }
      :host([error]) ::slotted(input), :host([error]) ::slotted(select), :host([error]) ::slotted(textarea) { border-color: var(--pas-color-danger); }
    `,
  ];

  private get control() {
    return this.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(':scope > input, :scope > select, :scope > textarea');
  }

  override updated() {
    const control = this.control;
    if (!control) return;
    if (!control.id) control.id = this.uid;
    if (!this.labelEl) {
      this.labelEl = document.createElement('label');
      this.labelEl.slot = 'label';
      this.prepend(this.labelEl);
    }
    this.labelEl.htmlFor = control.id;
    this.labelEl.textContent = this.label;

    const text = this.error ?? this.hint ?? '';
    if (text && !this.descEl) {
      this.descEl = document.createElement('span');
      this.descEl.slot = 'description';
      this.descEl.id = `${this.uid}-desc`;
      this.append(this.descEl);
    }
    if (this.descEl) {
      this.descEl.textContent = text;
      this.descEl.hidden = !text;
      if (this.error) this.descEl.setAttribute('role', 'alert');
      else this.descEl.removeAttribute('role');
    }
    if (text) control.setAttribute('aria-describedby', `${this.uid}-desc`);
    else control.removeAttribute('aria-describedby');
    if (this.error) control.setAttribute('aria-invalid', 'true');
    else control.removeAttribute('aria-invalid');
  }

  override render() {
    return html`<slot name="label"></slot><slot></slot><slot name="description"></slot>`;
  }
}

defineOnce('pas-field', PasField);
