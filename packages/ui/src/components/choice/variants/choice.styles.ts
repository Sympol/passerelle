import { css } from 'lit';

/** A choice is outlined, never filled: a filled shape is a button, and a button acts. */
export const choiceStyles = css`
  .group { gap: var(--pas-space-5); }
  .tile {
    gap: var(--pas-space-4);
    height: var(--pas-size-control-lg);
    padding: 0 var(--pas-space-5);
    border-radius: var(--pas-shape-input);
    background: color-mix(in srgb, var(--pas-color-text) 6%, transparent);
    box-shadow: inset 0 0 0 2px transparent;
    font: var(--pas-font-weight-medium) var(--pas-font-size-body) / 1 var(--pas-font-family-sans);
    transition: background-color var(--pas-duration-fast) var(--pas-easing-out), box-shadow var(--pas-duration-base) var(--pas-easing-out), transform var(--pas-duration-instant) var(--pas-easing-out);
  }
  .end .tile { border-radius: var(--pas-shape-input-mirrored); }
  .icon { transition: transform var(--pas-duration-base) var(--pas-easing-out); }
  ::slotted(*) { width: var(--pas-space-6); height: var(--pas-space-6); }
  .icons { gap: var(--pas-space-4); }
  .icons .tile { width: var(--pas-size-control-lg); padding: 0; }
  .tile:active { transform: scale(0.97); }
  .tile:has(:checked) { background: transparent; box-shadow: inset 0 0 0 2px var(--pas-color-brand); }
  .tile:has(:focus-visible) { outline: 2px solid var(--pas-color-focus); outline-offset: 3px; }
  @media (hover: hover) and (pointer: fine) {
    .tile:not(:has(:checked)):hover { background: color-mix(in srgb, var(--pas-color-text) 10%, transparent); }
    .tile:not(:has(:checked)):hover .icon { transform: translateY(-3px); }
  }
`;
