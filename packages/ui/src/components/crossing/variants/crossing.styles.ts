import { css } from 'lit';

/** Each state to its tokens and its motion. */
export const crossingStyles = css`
  path { fill: var(--pas-color-line-strong);
    transition: fill var(--pas-duration-base) var(--pas-easing-out), transform var(--pas-duration-base) var(--pas-easing-out), opacity var(--pas-duration-base); }
  :host([state='pending']) .major { fill: var(--pas-color-pending); }
  :host([state='pending']) .minor { fill: var(--pas-color-pending); opacity: 0.38; animation: breathe 2.4s var(--pas-easing-in-out) infinite; }
  :host([state='unconfirmed']) path { fill: var(--pas-color-pending); }
  :host([state='unconfirmed']) .minor { opacity: 0.38; transform: scale(0.618); }
  :host([state='succeeded']) path { fill: var(--pas-color-success); }
  :host([state='succeeded']) .minor { animation: rise var(--pas-duration-crossing) var(--pas-easing-out) both; }
  :host([state='failed']) path { fill: var(--pas-color-danger); }
  :host([state='failed']) .minor { transform: translateX(8px); opacity: 0.38; }
  :host([state='expired']) svg { opacity: 0.5; }
  @keyframes breathe { 0%, 100% { transform: scale(0.618); } 50% { transform: scale(1); } }
  @keyframes rise { from { transform: scale(0.618); opacity: 0.38; } to { transform: none; opacity: 1; } }
  @media (prefers-reduced-motion: reduce) {
    :host([state='pending']) .minor, :host([state='succeeded']) .minor { animation: none; }
    path { transition: none; }
  }
`;
