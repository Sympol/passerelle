import { css } from 'lit';

/** Shared base for every component: tokens only, no hard-coded values. */
export const base = css`
  :host {
    box-sizing: border-box;
    font-family: var(--pas-font-family-sans);
    color: var(--pas-color-text);
    -webkit-font-smoothing: antialiased;
  }
  :host([hidden]) {
    display: none !important;
  }
  *,
  *::before,
  *::after {
    box-sizing: inherit;
  }
  :focus-visible {
    outline: 2px solid var(--pas-color-focus);
    outline-offset: 3px;
  }
  @media (prefers-reduced-motion: reduce) {
    *,
    *::before,
    *::after {
      animation-duration: 1ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 1ms !important;
    }
  }
`;

/** Tabular figures for anything that is compared in columns. */
export const numeric = css`
  .numeric {
    font-variant-numeric: tabular-nums;
    font-feature-settings: 'tnum' 1;
  }
`;

/** Hidden on screen, still read by screen readers. */
export const visuallyHidden = css`
  .vh {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
`;
