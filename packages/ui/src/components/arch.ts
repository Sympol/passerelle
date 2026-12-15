import { css, html, LitElement, svg } from 'lit';
import { ARCH_PATH } from '../internal/arch.js';
import { defineOnce } from '../internal/define.js';
import { base } from '../internal/styles.js';

export type ArchState = 'idle' | 'pending' | 'succeeded' | 'failed' | 'expired';

const LABELS: Record<ArchState, string> = { idle: '', pending: 'Waiting for the customer', succeeded: 'Paid', failed: 'Failed', expired: 'Expired' };

/**
 * The signature element: money crossing the bridge, customer on the left, merchant on the right.
 * One colour per meaning: `pending` sends a short ochre stroke across, `succeeded` draws the
 * whole arch in green (the only 890ms motion of the system), `failed` breaks it in clay,
 * `expired` fades it. With `prefers-reduced-motion` the states change without moving.
 */
export class PasArch extends LitElement {
  static override properties = { state: { reflect: true }, label: {} };
  declare state: ArchState;
  /** Accessible name. Defaults to an English word for the state. */
  declare label: string | undefined;

  constructor() {
    super();
    this.state = 'idle';
  }

  static override styles = [
    base,
    css`
      :host { display: block; width: 100%; aspect-ratio: 2 / 1; }
      svg { width: 100%; height: 100%; overflow: visible; }
      path { fill: none; stroke-width: 3; stroke-linecap: round; }
      .track { stroke: var(--pas-color-line-strong); transition: stroke var(--pas-duration-base) var(--pas-easing-out), opacity var(--pas-duration-base); }
      .pulse { stroke: var(--pas-color-pending); stroke-dasharray: 0.14 1; stroke-dashoffset: 0.14; opacity: 0; }
      .fill { stroke: var(--pas-color-success); stroke-dasharray: 1 1; stroke-dashoffset: 1; transition: stroke-dashoffset var(--pas-duration-arch) var(--pas-easing-in-out); }
      .end { fill: var(--pas-color-surface); stroke: var(--pas-color-line-strong); stroke-width: 3; transition: fill var(--pas-duration-base), stroke var(--pas-duration-base); }
      :host([state='pending']) .pulse { opacity: 1; animation: cross 2.4s var(--pas-easing-in-out) infinite; }
      :host([state='pending']) .from { stroke: var(--pas-color-pending); }
      :host([state='succeeded']) .fill { stroke-dashoffset: 0; }
      :host([state='succeeded']) .end { fill: var(--pas-color-success); stroke: var(--pas-color-success); }
      :host([state='failed']) .track { stroke: var(--pas-color-danger); stroke-dasharray: 0.43 0.14 0.43; }
      :host([state='failed']) .end { stroke: var(--pas-color-danger); }
      :host([state='expired']) .track { stroke-dasharray: 0.01 0.03; }
      :host([state='expired']) svg { opacity: 0.5; }
      @keyframes cross { from { stroke-dashoffset: 0.14; } 72%, to { stroke-dashoffset: -1; } }
      @media (prefers-reduced-motion: reduce) {
        :host([state='pending']) .pulse { animation: none; stroke-dasharray: 0.14 0.43; stroke-dashoffset: -0.43; }
        .fill { transition: none; }
      }
    `,
  ];

  override render() {
    return html`<svg viewBox="0 0 100 50" role="img" aria-label=${this.label ?? LABELS[this.state]}>
      ${svg`
        <path class="track" d=${ARCH_PATH} pathLength="1" />
        <path class="pulse" d=${ARCH_PATH} pathLength="1" />
        <path class="fill" d=${ARCH_PATH} pathLength="1" />
        <circle class="end from" cx="6" cy="46" r="3.6" />
        <circle class="end to" cx="94" cy="46" r="3.6" />
      `}
    </svg>`;
  }
}

defineOnce('pas-arch', PasArch);
