import { css } from 'lit';

/** Each size to its tokens. */
export const amountStyles = css`
  :host { font-weight: var(--pas-font-weight-semibold); font-size: var(--pas-font-size-body); }
  :host([size='lead']) { font-size: var(--pas-font-size-lead); }
  :host([size='title']) { font-size: var(--pas-font-size-title); }
  :host([size='headline']) { font-size: var(--pas-font-size-headline); font-weight: var(--pas-font-weight-bold); letter-spacing: var(--pas-font-tracking-tight); }
  :host([size='display-s']) { font-size: var(--pas-font-size-display-s); font-weight: var(--pas-font-weight-bold); letter-spacing: var(--pas-font-tracking-tight); }
  :host([size='display-m']) { font-size: var(--pas-font-size-display-m); font-weight: var(--pas-font-weight-bold); letter-spacing: var(--pas-font-tracking-tight); }
  :host([size='display-l']) { font-size: var(--pas-font-size-display-l); font-weight: var(--pas-font-weight-black); letter-spacing: var(--pas-font-tracking-tight); }
  /* Figures in Martian Mono: every digit the same width, so amounts line up in lists. */
  .numeric { font-family: var(--pas-font-family-mono); font-weight: var(--pas-font-weight-medium); font-stretch: 87.5%; letter-spacing: -0.02em; }
  .c { font-size: 0.618em; font-weight: var(--pas-font-weight-medium); color: var(--pas-color-text-muted); letter-spacing: 0; }
`;
