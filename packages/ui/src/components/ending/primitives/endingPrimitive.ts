import { css, html, svg } from 'lit';
import type { Ending } from '../../../endings.js';

export const endingLayout = css`
  /* The grid sits inside: a parent's ::slotted rule would win over :host. */
  :host { display: inline-block; }
  .mark { display: grid; justify-items: center; }
  svg { display: block; overflow: visible; }
  path { fill: none; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
`;

/**
 * The ending as the home page's dial draws it, from the golden point (703 on its 1138 units) to the
 * edge: the line, the dots for what nobody can see, the stops. Decorative: the digits say it.
 */
export const endingPrimitive = ({ suffix, ending }: { suffix: string; ending: Ending }) =>
  html`<span class="mark"><svg viewBox="695 -27 444 140" aria-hidden="true">${ending.line.map((d) => svg`<path d=${d} />`)}${(ending.unseen ?? []).map((d) => svg`<path class="dash" d=${d} />`)}${(ending.stops ?? []).map((p) => svg`<path class="stop" d=${`M${p}h0`} />`)}</svg><span class="digits">${suffix}</span></span>`;
