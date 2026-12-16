import { css } from 'lit';

/** Each variant to its tokens. */
export const statStyles = css`
  :host { gap: var(--pas-space-4); }
  .label { font-size: var(--pas-font-size-caption); font-weight: var(--pas-font-weight-semibold); color: var(--pas-color-text-muted); }
  .hint { font-size: var(--pas-font-size-caption); color: var(--pas-color-text-muted); }
  /* Both text colours change, so the unit of an amount in the slot follows too. */
  :host([variant='inverse']) { color: var(--pas-color-text-inverse); --pas-color-text: var(--pas-color-text-inverse); --pas-color-text-muted: var(--pas-color-text-inverse-muted); }
`;
