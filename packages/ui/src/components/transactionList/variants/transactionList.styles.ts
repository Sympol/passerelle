import { css } from 'lit';
import { ownGround } from '../../../internal/styles.js';

export const transactionListStyles = css`
  li + li { border-top: 1px solid var(--pas-color-line); }
  button {
    column-gap: var(--pas-space-6);
    padding: var(--pas-space-5) var(--pas-space-4); border-radius: var(--pas-shape-card);
    transition: background-color var(--pas-duration-fast) var(--pas-easing-out);
  }
  button:hover, button[aria-current='true'] { ${ownGround} background: var(--pas-color-surface-sunken); color: var(--pas-color-text); }
  button:focus-visible { outline: 2px solid var(--pas-color-focus); outline-offset: 0; }
  .who { gap: var(--pas-space-5); }
  .ref { font-weight: var(--pas-font-weight-semibold); }
  .meta { font-size: var(--pas-font-size-caption); color: var(--pas-color-text-muted); }
  .kind { font-size: var(--pas-font-size-caption); color: var(--pas-color-text-muted); }
  .empty { padding: var(--pas-space-8) 0; color: var(--pas-color-text-muted); }
`;
