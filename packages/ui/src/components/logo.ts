import { css, html, LitElement, nothing } from 'lit';
import { RIVES_VIEWBOX, rivesGlyph } from '../internal/rives.js';
import { defineOnce } from '../internal/define.js';
import { base } from '../internal/styles.js';

/** The Passerelle symbol (les deux rives) with an optional wordmark. */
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
      /* Cap height of the wordmark; the symbol keeps its golden rectangle. */
      svg { height: 0.95em; aspect-ratio: 100 / 61.8; flex: none; color: var(--pas-color-brand); }
      span { font-weight: var(--pas-font-weight-semibold); letter-spacing: -0.03em; }
    `,
  ];

  override render() {
    return html`<svg viewBox=${RIVES_VIEWBOX} role="img" aria-label="Passerelle">${rivesGlyph('currentColor')}</svg>
      ${this.wordmark ? html`<span aria-hidden="true">Passerelle</span>` : nothing}`;
  }
}

defineOnce('pas-logo', PasLogo);
