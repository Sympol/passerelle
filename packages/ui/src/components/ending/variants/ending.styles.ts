import { css } from 'lit';

/**
 * One ink for every ending: fourteen tiles in three colours were too loud next to the status
 * badges. The shape tells the story, the icon after the digits tells how it ends.
 */
export const endingStyles = css`
  .mark { gap: var(--pas-space-4); }
  .label { gap: var(--pas-space-2); }
  svg { width: var(--pas-space-8); height: 18px; }
  path { stroke: var(--pas-color-text-muted); stroke-width: 2; }
  .dash { stroke-dasharray: 0.1 5; }
  .stop { stroke-width: 6; }
  .digits { font: var(--pas-font-weight-medium) var(--pas-font-size-caption) / 1 var(--pas-font-family-mono); color: var(--pas-color-text); }
  .outcome { width: 13px; height: 13px; color: var(--pas-color-text-muted); }
`;
