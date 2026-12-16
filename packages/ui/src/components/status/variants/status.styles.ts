import { css } from 'lit';

/** Each status to its tokens. */
export const statusStyles = css`
  .s { gap: var(--pas-space-3); padding: var(--pas-space-2) var(--pas-space-5) var(--pas-space-2) var(--pas-space-4); line-height: var(--pas-font-line-height-snug); border-radius: var(--pas-shape-badge); font-size: var(--pas-font-size-caption); font-weight: var(--pas-font-weight-semibold); }
  pas-icon { font-size: 1.15em; }
  :host([status='pending']) .s { background: var(--pas-color-pending-surface); color: var(--pas-color-pending); }
  :host([status='unconfirmed']) .s { background: var(--pas-color-pending-surface); color: var(--pas-color-pending); }
  :host([status='succeeded']) .s { background: var(--pas-color-success-surface); color: var(--pas-color-success); }
  :host([status='failed']) .s { background: var(--pas-color-danger-surface); color: var(--pas-color-danger); }
  :host([status='expired']) .s { background: var(--pas-color-surface-sunken); color: var(--pas-color-text-muted); }
`;
