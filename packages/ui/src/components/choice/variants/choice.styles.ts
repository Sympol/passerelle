import { css } from 'lit';

/** A choice is outlined, never filled: a filled shape is a button, and a button acts. */
export const choiceStyles = css`
  /* One gap for every set of tiles, logos or words: a card of choices keeps one rhythm. */
  .group { gap: var(--pas-space-4); }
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
  .icons .tile { width: var(--pas-size-control-lg); padding: 0; }
  .tile:active { transform: scale(0.97); }
  .tile:has(:checked) { background: transparent; box-shadow: inset 0 0 0 2px var(--tone-brand); }
  .tile:has(:focus-visible) { outline: 2px solid var(--tone-focus); outline-offset: 3px; }
  @media (hover: hover) and (pointer: fine) {
    .tile:not(:has(:checked)):hover { background: color-mix(in srgb, var(--pas-color-text) 10%, transparent); }
    .tile:not(:has(:checked)):hover .icon { transform: translateY(-3px); }
  }
`;
