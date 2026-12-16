import { css, html } from 'lit';

export const statLayout = css`
  :host { display: grid; align-content: start; }
`;

export const statPrimitive = ({ label, hint }: { label: string; hint?: string }) =>
  html`<span class="label">${label}</span><slot></slot>${hint ? html`<span class="hint">${hint}</span>` : ''}`;
