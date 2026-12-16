import { css, html, type TemplateResult } from 'lit';

export const statusLayout = css`
  :host { display: inline-flex; }
  .s { display: inline-flex; align-items: center; }
`;

export const statusPrimitive = ({ icon, text }: { icon: TemplateResult; text: string }) =>
  html`<span class="s" part="status">${icon}<slot>${text}</slot></span>`;
