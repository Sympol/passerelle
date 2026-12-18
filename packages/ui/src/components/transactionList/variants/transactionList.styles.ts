import { css } from 'lit';
import { ownGround } from '../../../internal/styles.js';

export const transactionListStyles = css`
  /* The rules on both sides of a row fade when it lights up: no line may stick out past its rounded corners. */
  li + li { border-top: 1px solid var(--pas-color-line); transition: border-color var(--pas-duration-fast) var(--pas-easing-out); }
  li:is(:hover, :has(> [aria-current='true'])), li:is(:hover, :has(> [aria-current='true'])) + li { border-top-color: transparent; }
  button {
    column-gap: var(--pas-space-6);
    padding: var(--pas-space-5) var(--pas-space-4); border-radius: var(--pas-shape-card);
    transition: background-color var(--pas-duration-fast) var(--pas-easing-out), transform var(--pas-duration-instant) var(--pas-easing-out);
  }
  button:hover, button[aria-current='true'] { ${ownGround} background: var(--pas-color-surface-sunken); color: var(--pas-color-text); }
  /* A row opens something: it answers the pointer with a 3px step, as a choice tile lifts its icon. */
  .who { transition: transform var(--pas-duration-base) var(--pas-easing-out); }
  @media (hover: hover) and (pointer: fine) { button:hover .who { transform: translateX(var(--pas-space-2)); } }
  button:active { transform: scale(0.99); }
  @media (prefers-reduced-motion: reduce) { .who, button { transition: none; } button:hover .who, button:active { transform: none; } }
  button:focus-visible { outline: 2px solid var(--tone-focus); outline-offset: 0; }
  .who { gap: var(--pas-space-5); }
  .ref { font-weight: var(--pas-font-weight-semibold); }
  .meta { font-size: var(--pas-font-size-caption); color: var(--pas-color-text-muted); }
  .kind { font-size: var(--pas-font-size-caption); color: var(--pas-color-text-muted); }
  .empty { padding: var(--pas-space-8) 0; color: var(--pas-color-text-muted); }
`;
