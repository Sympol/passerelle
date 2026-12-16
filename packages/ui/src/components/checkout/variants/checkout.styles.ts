import { css } from 'lit';
import { ownGround } from '../../../internal/styles.js';

export const checkoutStyles = css`
  :host { max-width: var(--pas-size-sheet); }
  .sheet { gap: var(--pas-space-6); padding: var(--pas-space-7) var(--pas-space-6) var(--pas-space-6); border-radius: var(--pas-shape-sheet); background: var(--pas-color-surface); box-shadow: var(--pas-shadow-overlay); }
  :host(:not([flat])) .sheet { ${ownGround} color: var(--pas-color-text); }
  :host([flat]) .sheet { padding: 0; background: none; box-shadow: none; border-radius: 0; }
  .head { gap: var(--pas-space-5); }
  .to { font-size: var(--pas-font-size-caption); color: var(--pas-color-text-muted); }
  .to b { font-size: var(--pas-font-size-body); color: var(--pas-color-text); }
  .amount { gap: var(--pas-space-4); }
  .msg { gap: var(--pas-space-3); }
  .msg strong { font-size: var(--pas-font-size-body); font-weight: var(--pas-font-weight-semibold); }
  .msg span { font-size: var(--pas-font-size-body); color: var(--pas-color-text-muted); line-height: var(--pas-font-line-height-normal); }
  .clock { font-size: var(--pas-font-size-caption); color: var(--pas-color-text-muted); }
  dl { gap: var(--pas-space-4) var(--pas-space-5); padding: var(--pas-space-5) 0; border-block: 1px solid var(--pas-color-line); font-size: var(--pas-font-size-caption); }
  dt { color: var(--pas-color-text-muted); }
  dd { font-weight: var(--pas-font-weight-semibold); }
  dd.mono { font-family: var(--pas-font-family-mono); font-weight: var(--pas-font-weight-medium); font-stretch: 87.5%; }
  .actions { gap: var(--pas-space-4); }
  .safety, .note { font-size: var(--pas-font-size-caption); color: var(--pas-color-text-muted); }
`;
