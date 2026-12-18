import { css } from 'lit';

/** The line in the colour of how it ends, at the size of a tile: 55 by 17, a 2px line, 6px stops. */
export const endingStyles = css`
  :host { --tone: var(--tone-brand); }
  .mark { gap: var(--pas-space-2); }
  :host([tone='danger']) { --tone: var(--tone-danger); }
  :host([tone='pending']) { --tone: var(--pas-color-text-muted); }
  svg { width: var(--pas-space-8); height: 17px; }
  path { stroke: var(--tone); stroke-width: 2; }
  .dash { stroke-dasharray: 0.1 5; }
  .stop { stroke-width: 6; }
  .digits { font: var(--pas-font-weight-medium) var(--pas-font-size-caption) / 1 var(--pas-font-family-mono); color: var(--pas-color-text); }
`;
