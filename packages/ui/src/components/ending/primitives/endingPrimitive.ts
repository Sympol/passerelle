import { css, html, svg, type TemplateResult } from 'lit';
import type { Ending } from '../../../endings.js';

export const endingLayout = css`
  /* The grid sits inside: a parent's ::slotted rule would win over :host. */
  :host { display: inline-block; }
  .mark { display: grid; justify-items: center; }
  .label { display: inline-flex; align-items: center; }
  svg { display: block; overflow: visible; }
  path { fill: none; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
`;

/**
 * Every drawing starts on the same rail (y = 7 on the dial's units) and only goes down from it,
 * at most to y = 111. One box fits them all, with room for a stop at each edge: the rails line up
 * from tile to tile, and so do the digits under them.
 */
const VIEWBOX = '677 -19 480 156';

/** The ending as the home page's dial draws it: the line, the dots for what nobody can see, the stops. */
export const endingPrimitive = ({ suffix, ending, outcome }: { suffix: string; ending: Ending; outcome: TemplateResult }) =>
  html`<span class="mark"><svg viewBox=${VIEWBOX} aria-hidden="true">${ending.line.map((d) => svg`<path d=${d} />`)}${(ending.unseen ?? []).map((d) => svg`<path class="dash" d=${d} />`)}${(ending.stops ?? []).map((p) => svg`<path class="stop" d=${`M${p}h0`} />`)}</svg><span class="label"><span class="digits">${suffix}</span>${outcome}</span></span>`;
