import { css } from 'lit';

/** Shared base for every component: tokens only, no hard-coded values. */
export const base = css`
  :host {
    box-sizing: border-box;
    font-family: var(--pas-font-family-sans);
    color: var(--pas-color-text);
    -webkit-font-smoothing: antialiased;
    /*
     * The text colours for a part that paints its own background. An inverse surface changes the
     * text colours of everything in it; --pas-in-inverse is set, and empty, only there. It makes
     * --on-* valid, and the part takes the colours that go with its ground. Elsewhere --on-* is
     * invalid and the colours of the parent stay.
     */
    --on-text: var(--pas-in-inverse) var(--pas-color-on-surface);
    --on-muted: var(--pas-in-inverse) var(--pas-color-on-surface-muted);
    --ground-text: var(--on-text, var(--pas-color-text));
    --ground-muted: var(--on-muted, var(--pas-color-text-muted));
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

/** For the rule of a part that paints its own background and holds other components. */
export const ownGround = css`
  --pas-in-inverse: initial;
  --pas-color-text: var(--ground-text);
  --pas-color-text-muted: var(--ground-muted);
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
