import { css, html, LitElement } from 'lit';
import { currencyLabel, formatAmount } from '../internal/format.js';
import { defineOnce } from '../internal/define.js';
import { base, numeric } from '../internal/styles.js';

/** A money amount: tabular figures, the currency smaller beside it. Amounts are in the smallest unit. */
export class PasAmount extends LitElement {
  static override properties = {
    value: { type: Number },
    currency: {},
    locale: {},
    size: { reflect: true },
  };
  declare value: number;
  declare currency: string;
  declare locale: string;
  declare size: 'body' | 'lead' | 'title' | 'headline' | 'display-s' | 'display-m' | 'display-l';

  constructor() {
    super();
    this.value = 0;
    this.currency = 'XAF';
    this.locale = 'fr-FR';
    this.size = 'body';
  }

  static override styles = [
    base,
    numeric,
    css`
      :host { display: inline-flex; align-items: baseline; gap: 0.3em; font-weight: var(--pas-font-weight-semibold); font-size: var(--pas-font-size-body); white-space: nowrap; }
      :host([size='lead']) { font-size: var(--pas-font-size-lead); }
      :host([size='title']) { font-size: var(--pas-font-size-title); }
      :host([size='headline']) { font-size: var(--pas-font-size-headline); font-weight: var(--pas-font-weight-bold); letter-spacing: var(--pas-font-tracking-tight); }
      :host([size='display-s']) { font-size: var(--pas-font-size-display-s); font-weight: var(--pas-font-weight-bold); letter-spacing: var(--pas-font-tracking-tight); }
      :host([size='display-m']) { font-size: var(--pas-font-size-display-m); font-weight: var(--pas-font-weight-bold); letter-spacing: var(--pas-font-tracking-tight); }
      :host([size='display-l']) { font-size: var(--pas-font-size-display-l); font-weight: var(--pas-font-weight-black); letter-spacing: var(--pas-font-tracking-tight); }
      /* Figures in Martian Mono: every digit the same width, so amounts line up in lists. */
      .numeric { font-family: var(--pas-font-family-mono); font-weight: var(--pas-font-weight-medium); font-stretch: 87.5%; letter-spacing: -0.02em; }
      .c { font-size: 0.618em; font-weight: var(--pas-font-weight-medium); color: var(--pas-color-text-muted); letter-spacing: 0; }
    `,
  ];

  override render() {
    const formatted = formatAmount(this.value, this.currency, this.locale);
    const label = currencyLabel(this.currency);
    return html`<span class="numeric" aria-label="${formatted} ${label}">${formatted}</span><span class="c" aria-hidden="true">${label}</span>`;
  }
}

defineOnce('pas-amount', PasAmount);
