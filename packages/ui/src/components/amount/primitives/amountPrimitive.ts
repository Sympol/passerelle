import { css, html } from 'lit';

export const amountLayout = css`
  :host { display: inline-flex; align-items: baseline; gap: 0.3em; white-space: nowrap; }
`;

export const amountPrimitive = ({ figures, unit, label }: { figures: string; unit: string; label: string }) =>
  html`<span class="numeric" aria-label=${label}>${figures}</span><span class="c" aria-hidden="true">${unit}</span>`;
