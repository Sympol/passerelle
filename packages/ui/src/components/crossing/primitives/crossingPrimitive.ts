import { css, html, svg } from 'lit';
import { RIVE_MAJOR, RIVE_MINOR, RIVES_VIEWBOX } from '../../../internal/rives.js';

export const crossingLayout = css`
  :host { display: block; width: 100%; aspect-ratio: 100 / 61.8; }
  svg { width: 100%; height: 100%; overflow: visible; }
  path { transform-origin: 61.8px 61.8px; transform-box: view-box; }
`;

/** Both banks on the golden rectangle, scaled from the point where they meet. */
export const crossingPrimitive = ({ label }: { label: string }) => html`<svg viewBox=${RIVES_VIEWBOX} role="img" aria-label=${label}>
      ${svg`<path class="major" d=${RIVE_MAJOR} /><path class="minor" d=${RIVE_MINOR} />`}
    </svg>`;
