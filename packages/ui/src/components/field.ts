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
  static override properties = { label: {}, hint: {}, error: { reflect: true }, leading: {}, trailing: {} };
  declare label: string;
  declare hint: string | undefined;
  declare error: string | undefined;
  /** Shown inside the field before the value, e.g. "+237". */
  declare leading: string | undefined;
  /** Shown inside the field after the value, e.g. "FCFA". */
  declare trailing: string | undefined;
  private readonly uid = `pas-field-${++uid}`;
  private labelEl: HTMLLabelElement | null = null;
  private descEl: HTMLSpanElement | null = null;

  constructor() {
    super();
    this.label = '';
  }

  /*
   * One field, one shape: a soft well (no hard border) with the three major corners and the minor
   * one bottom left. Text, leading and trailing labels and the select chevron all sit on the same 21px inset,
   * so the field is symmetric: the chevron is as far from the right edge as the text is from the
   * left. The chevron is drawn here, on the golden ratio (10 x 6.18), never by the browser.
   */
  static override styles = [
    base,
    css`
      :host { --inset: var(--pas-space-6); display: grid; gap: var(--pas-space-4); }
      ::slotted(label) { font-size: var(--pas-font-size-caption); font-weight: var(--pas-font-weight-semibold); letter-spacing: 0.01em; color: var(--pas-color-text); }
      ::slotted([slot='description']) { font-size: var(--pas-font-size-caption); line-height: 1.5; color: var(--pas-color-text-muted); }
      :host([error]) ::slotted([slot='description']) { color: var(--pas-color-danger); font-weight: var(--pas-font-weight-medium); }
      .control { position: relative; display: grid; }
      ::slotted(input), ::slotted(select), ::slotted(textarea) {
        box-sizing: border-box;
        width: 100%;
        min-width: 0;
        height: var(--pas-size-control-lg);
        margin: 0;
        padding: 0 var(--inset);
        border: 0;
        border-radius: var(--pas-shape-input);
        /* A tint of the text colour, so the well reads on any surface, light or dark. */
        background: color-mix(in srgb, var(--pas-color-text) 6%, transparent);
        box-shadow: inset 0 0 0 1px transparent;
        color: var(--pas-color-text);
        font: var(--pas-font-weight-medium) max(16px, var(--pas-font-size-body)) / 1.2 var(--pas-font-family-sans);
        appearance: none;
        -webkit-appearance: none;
        transition: background-color var(--pas-duration-fast) var(--pas-easing-out), box-shadow var(--pas-duration-fast) var(--pas-easing-out);
      }
      ::slotted(textarea) { height: auto; min-height: calc(var(--pas-size-control-lg) * 1.618); padding-block: var(--pas-space-5); resize: vertical; }
      ::slotted(select) { padding-right: calc(var(--inset) * 2 + 10px); cursor: pointer; }
      ::slotted(:hover) { box-shadow: inset 0 0 0 1px var(--pas-color-line-strong); }
      ::slotted(:focus-visible) { outline: none; background: var(--pas-color-surface); box-shadow: inset 0 0 0 2px var(--pas-color-focus), 0 0 0 4px var(--pas-color-info-surface); }
      ::slotted(:disabled) { opacity: 0.55; cursor: not-allowed; }
      :host([error]) ::slotted(input), :host([error]) ::slotted(select), :host([error]) ::slotted(textarea) { background: var(--pas-color-danger-surface); box-shadow: inset 0 0 0 1.5px var(--pas-color-danger); }
      .chevron { position: absolute; right: var(--inset); top: 50%; width: 10px; height: 6.18px; margin-top: -3.09px; color: var(--pas-color-text-muted); pointer-events: none; display: none; }
      :host([data-kind='select']) .chevron { display: block; }
      .affix { position: absolute; top: 0; bottom: 0; display: flex; align-items: center; font: var(--pas-font-weight-medium) max(16px, var(--pas-font-size-body)) / 1.2 var(--pas-font-family-sans); color: var(--pas-color-text-muted); pointer-events: none; }
      .prefix { left: var(--inset); }
      .suffix { right: var(--inset); }
      .affix:empty { display: none; }
      /* Micro-motion: the label and the chevron answer the focus, an error nudges the field once. */
      ::slotted(label), .chevron, .affix { transition: color var(--pas-duration-fast) var(--pas-easing-out), transform var(--pas-duration-fast) var(--pas-easing-out); }
      :host(:focus-within) ::slotted(label) { color: var(--pas-color-focus); }
      :host(:focus-within) .chevron { color: var(--pas-color-focus); transform: translateY(2px); }
      :host(:focus-within) .affix { color: var(--pas-color-text); }
      :host([error]) ::slotted(label) { color: var(--pas-color-danger); }
      @media (prefers-reduced-motion: no-preference) {
        :host([error]) .control { animation: pas-nudge 377ms var(--pas-easing-out); }
        :host([error]) ::slotted([slot='description']) { animation: pas-rise 233ms var(--pas-easing-out); }
        @keyframes pas-nudge { 0%, 100% { transform: none; } 25% { transform: translateX(-3px); } 50% { transform: translateX(3px); } 75% { transform: translateX(-1px); } }
        @keyframes pas-rise { from { opacity: 0; transform: translateY(-3px); } }
      }
      @media (prefers-reduced-motion: reduce) {
        ::slotted(*), .chevron, .affix { transition: none !important; }
      }
    `,
  ];

  private observer: ResizeObserver | undefined;

  override firstUpdated() {
    // The affixes change width when the web font arrives: keep the value one gap away from them.
    this.observer = new ResizeObserver(() => this.fitAffixes());
    for (const el of this.renderRoot.querySelectorAll('.affix')) this.observer.observe(el);
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.observer?.disconnect();
  }

  private fitAffixes() {
    const control = this.control;
    if (!control) return;
    const gap = 8;
    const pre = this.renderRoot.querySelector<HTMLElement>('.prefix');
    const suf = this.renderRoot.querySelector<HTMLElement>('.suffix');
    control.style.paddingLeft = this.leading && pre ? `calc(var(--pas-space-6) + ${pre.offsetWidth + gap}px)` : '';
    control.style.paddingRight = this.trailing && suf ? `calc(var(--pas-space-6) + ${suf.offsetWidth + gap}px)` : '';
  }

  private get control() {
    return this.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(':scope > input, :scope > select, :scope > textarea');
  }

  override updated() {
    const control = this.control;
    if (!control) return;
    if (!control.id) control.id = this.uid;
    this.dataset.kind = control.localName;
    this.fitAffixes();
    if (!this.labelEl) {
      this.labelEl = document.createElement('label');
      this.labelEl.slot = 'label';
      this.prepend(this.labelEl);
    }
    this.labelEl.htmlFor = control.id;
    this.labelEl.textContent = this.label;
    // Screen readers hear the unit or prefix with the label, e.g. "Amount, FCFA".
    const affix = [this.leading, this.trailing].filter(Boolean).join(' ');
    if (affix) {
      const sr = document.createElement('span');
      sr.textContent = `, ${affix}`;
      sr.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
      this.labelEl.append(sr);
    }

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
    return html`<slot name="label"></slot>
      <div class="control">
        <slot></slot>
        <span class="affix prefix" aria-hidden="true">${this.leading ?? ''}</span>
        <span class="affix suffix" aria-hidden="true">${this.trailing ?? ''}</span>
        <svg class="chevron" viewBox="0 0 10 6.18" fill="none" aria-hidden="true"><path d="M1 1l4 4.18L9 1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </div>
      <slot name="description"></slot>`;
  }
}

defineOnce('pas-field', PasField);
