import { css, html, LitElement } from 'lit';
import { defineOnce } from '../internal/define.js';
import { base } from '../internal/styles.js';

/** A figure that answers one question ("How much came in today?"). Put the value in the slot. */
export class PasStat extends LitElement {
  static override properties = { label: {}, hint: {}, variant: { reflect: true } };
  declare label: string;
  declare hint: string | undefined;
  declare variant: 'plain' | 'inverse';

  constructor() {
    super();
    this.label = '';
    this.variant = 'plain';
  }

  static override styles = [
    base,
    css`
      :host { display: grid; align-content: start; gap: var(--pas-space-4); }
      .label { font-size: var(--pas-font-size-caption); font-weight: var(--pas-font-weight-semibold); color: var(--pas-color-text-muted); }
      .hint { font-size: var(--pas-font-size-caption); color: var(--pas-color-text-muted); }
      :host([variant='inverse']) { color: var(--pas-color-text-inverse); --pas-color-text: var(--pas-color-text-inverse); }
      :host([variant='inverse']) .label, :host([variant='inverse']) .hint { color: var(--pas-color-text-inverse); opacity: 0.72; }
    `,
  ];

  override render() {
    return html`<span class="label">${this.label}</span><slot></slot>${this.hint ? html`<span class="hint">${this.hint}</span>` : ''}`;
  }
}

defineOnce('pas-stat', PasStat);
