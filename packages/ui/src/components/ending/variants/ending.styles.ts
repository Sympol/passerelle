import { css } from 'lit';

/**
 * One ink, and red for the endings that fail: the question a developer asks of the grid is "which
 * ones break?". Success is the default and needs no colour, green stays in the status badges, and
 * waiting already shows as dots and gaps. No icon: it was a third code to read for what the shape says.
 */
export const endingStyles = css`
  .mark { gap: var(--pas-space-4); }
  .named { column-gap: var(--pas-space-5); }
  svg { width: var(--pas-space-8); height: 18px; }
  path { stroke: var(--pas-color-text-muted); stroke-width: 2; }
  .danger path { stroke: var(--pas-color-danger); }
  .dash { stroke-dasharray: 0.1 5; }
  .stop { stroke-width: 6; }
  .digits { font: var(--pas-font-weight-medium) var(--pas-font-size-caption) / 1 var(--pas-font-family-mono); color: var(--pas-color-text); }
  /* In a row the name is what you read first, the digits are what you type: the name in ink, the digits quieter. */
  .named .digits { color: var(--pas-color-text-muted); }
  .name { font: var(--pas-font-weight-medium) var(--pas-font-size-caption) / 1.3 var(--pas-font-family-sans); color: var(--pas-color-text); }
`;
