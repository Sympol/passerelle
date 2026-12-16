import { css, html, nothing, type TemplateResult } from 'lit';

export const checkoutLayout = css`
  :host { display: block; width: 100%; }
  .sheet { display: grid; }
  .head { display: flex; align-items: center; justify-content: space-between; }
  .to { text-align: right; }
  .to b { display: block; }
  .amount { display: grid; justify-items: center; text-align: center; }
  pas-crossing { width: 38.2%; }
  .msg { display: grid; margin: 0; text-align: center; text-wrap: balance; }
  .clock { font-variant-numeric: tabular-nums; }
  dl { display: grid; grid-template-columns: auto 1fr; margin: 0; }
  dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .actions { display: grid; }
  .actions:not(:has(*)) { display: none; }
  .safety, .note { text-align: center; text-wrap: balance; }
`;

export interface CheckoutPrimitiveProps {
  lang: string;
  operator: TemplateResult;
  merchant?: { caption: string; name: string };
  crossing: TemplateResult;
  amount: TemplateResult;
  title: string;
  instructions?: string;
  countdown?: string;
  resend?: TemplateResult;
  rows: readonly { label: string; value: string; number: boolean }[];
  safety?: string;
}

export const checkoutPrimitive = (p: CheckoutPrimitiveProps) => html`<section class="sheet" aria-labelledby="amount" lang=${p.lang}>
      <div class="head">
        ${p.operator}
        ${p.merchant ? html`<span class="to">${p.merchant.caption}<b>${p.merchant.name}</b></span>` : nothing}
      </div>
      <div class="amount" id="amount">
        ${p.crossing}
        ${p.amount}
      </div>
      <p class="msg" role="status" aria-live="polite">
        <strong>${p.title}</strong>
        ${p.instructions ? html`<span>${p.instructions}</span>` : nothing}
        ${p.countdown ? html`<span class="clock">${p.countdown}</span>` : nothing}
      </p>
      <div class="actions">
        <slot name="actions"></slot>
        ${p.resend ?? nothing}
      </div>
      <dl>
        ${p.rows.map(
          (r) => html`<dt>${r.label}</dt><dd class=${r.number ? 'mono' : nothing}>${r.value}</dd>
        `,
        )}
      </dl>
      ${p.safety ? html`<span class="safety">${p.safety}</span>` : nothing}
      <span class="note"><slot name="note"></slot></span>
    </section>`;
