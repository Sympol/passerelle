import { css, html, type TemplateResult } from 'lit';
import { RIVES_VIEWBOX, rivesGlyph } from '../../../internal/rives.js';

export const operatorLayout = css`
  :host { display: inline-flex; align-items: center; }
  .mark { position: relative; display: grid; place-items: center; flex: none; overflow: hidden; }
  .mark::after { content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; }
  .mark.logo img { width: 100%; height: 100%; object-fit: cover; display: block; }
  /* Sized from the mark so the symbol stays centred at any size, nudged up for its low weight. */
  svg { width: 62%; aspect-ratio: 100 / 61.8; transform: translateY(-4%); }
`;

export const logoMarkPrimitive = ({ src, ownShape }: { src: string; ownShape: boolean }) =>
  html`<span class=${ownShape ? 'mark logo own' : 'mark logo'} part="mark" aria-hidden="true"><img src=${src} alt="" draggable="false" /></span>`;

export const symbolMarkPrimitive = ({ color }: { color: string }) =>
  html`<span class="mark" part="mark" aria-hidden="true"><svg viewBox=${RIVES_VIEWBOX}>${rivesGlyph(color)}</svg></span>`;

export const operatorPrimitive = ({ mark, name, hideName }: { mark: TemplateResult; name: string; hideName: boolean }) =>
  html`${mark}<span class=${hideName ? 'vh' : ''}>${name}</span>`;
