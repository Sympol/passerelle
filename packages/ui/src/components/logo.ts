import { css, html, LitElement, nothing, svg } from 'lit';
import { ARCH_PATH } from '../internal/arch.js';
import { defineOnce } from '../internal/define.js';
import { base } from '../internal/styles.js';

/** The Passerelle mark (an arch resting on 2 points) with an optional wordmark. */
export class PasLogo extends LitElement {
  static override properties = { wordmark: { type: Boolean, reflect: true } };
  declare wordmark: boolean;

  constructor() {
    super();
    this.wordmark = true;
  }

  static override styles = [
    base,
    css`
      :host { display: inline-flex; align-items: center; gap: 0.5em; font-size: var(--pas-font-size-lead); color: var(--pas-color-text); }
      svg { height: 1.25em; width: 2.5em; overflow: visible; }
      .arch { fill: none; stroke: currentColor; stroke-width: 9; stroke-linecap: round; }
      .dot { fill: var(--pas-color-text); }
      span { font-weight: var(--pas-font-weight-bold); letter-spacing: var(--pas-font-tracking-tight); }
    `,
  ];

  override render() {
    return html`<svg viewBox="0 0 100 50" role="img" aria-label="Passerelle">
        ${svg`<path class="arch" d=${ARCH_PATH} /><circle class="dot" cx="94" cy="46" r="7" />`}
      </svg>
      ${this.wordmark ? html`<span aria-hidden="true">Passerelle</span>` : nothing}`;
  }
}

defineOnce('pas-logo', PasLogo);
