import { css } from 'lit';
import { ownGround } from '../../../internal/styles.js';

export const transactionListStyles = css`
  /* A rule runs from the row's content to its content (inset by the row's padding), and the rules on
     both sides of a row fade when it lights up: no line sticks out past its rounded corners. */
  li + li::before { inset-inline: var(--pas-space-4); background: var(--pas-color-line); transition: opacity var(--pas-duration-fast) var(--pas-easing-out); }
  li:is(:hover, :has(> [aria-current='true']))::before, li:is(:hover, :has(> [aria-current='true'])) + li::before { opacity: 0; }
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
  /* On a phone the status goes under the words, not under the logo: same left edge as the reference, 8px below. */
  @media (max-width: 610px) {
    button { row-gap: var(--pas-space-4); }
    .state { padding-inline-start: calc(var(--pas-size-control-sm) + var(--pas-space-5)); }
  }
`;
