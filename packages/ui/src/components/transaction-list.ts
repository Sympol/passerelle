import { css, html, LitElement, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { formatPhone } from '../internal/format.js';
import { defineOnce } from '../internal/define.js';
import { base } from '../internal/styles.js';
import type { Status } from './status.js';
import './amount.js';
import './operator.js';
import './status.js';

export interface ListTransaction {
  id: string;
  object: 'payment' | 'payout';
  operator: string;
  amount: number;
  currency: string;
  phone: string;
  reference: string | null;
  status: Status;
  failure_code: string | null;
  created_at: string;
}

/**
 * Transactions as a list people scan: who, how much, what happened. Selecting a row opens details.
 *
 * @fires pas-select - detail: { id }
 */
export class PasTransactionList extends LitElement {
  static override properties = { transactions: { attribute: false }, empty: {}, selected: {} };
  declare transactions: ListTransaction[];
  declare empty: string;
  declare selected: string | undefined;

  constructor() {
    super();
    this.transactions = [];
    this.empty = 'No transaction yet.';
  }

  static override styles = [
    base,
    css`
      :host { display: block; }
      /* One grid for the whole list: every row shares the same column tracks (subgrid),
         so an amount always sits in the amount column, whatever the width of a status. */
      ol { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr) max-content max-content; }
      li { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; }
      li + li { border-top: 1px solid var(--pas-color-line); }
      button {
        all: unset; box-sizing: border-box; cursor: pointer;
        grid-column: 1 / -1; display: grid; grid-template-columns: subgrid; align-items: center; column-gap: var(--pas-space-6);
        padding: var(--pas-space-5) var(--pas-space-4); border-radius: var(--pas-radius-button);
        transition: background-color var(--pas-duration-fast) var(--pas-easing-out);
      }
      .state { display: flex; justify-content: flex-start; }
      button:hover, button[aria-current='true'] { background: var(--pas-color-surface-sunken); }
      button:focus-visible { outline: 2px solid var(--pas-color-focus); outline-offset: 0; }
      .who { display: flex; align-items: center; gap: var(--pas-space-5); min-width: 0; }
      .who-text { display: grid; min-width: 0; }
      .ref { font-weight: var(--pas-font-weight-semibold); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .meta { font-size: var(--pas-font-size-caption); color: var(--pas-color-text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .money { display: grid; justify-items: end; }
      .kind { font-size: var(--pas-font-size-caption); color: var(--pas-color-text-muted); }
      .empty { padding: var(--pas-space-8) 0; text-align: center; color: var(--pas-color-text-muted); }
      @media (max-width: 610px) { ol { grid-template-columns: minmax(0, 1fr) max-content; } .state { grid-column: 1 / -1; } }
    `,
  ];

  private select(id: string) {
    this.selected = id;
    this.dispatchEvent(new CustomEvent('pas-select', { detail: { id }, bubbles: true, composed: true }));
  }

  override render() {
    if (!this.transactions.length) return html`<p class="empty">${this.empty}</p>`;
    return html`<ol>
      ${repeat(
        this.transactions,
        (t) => t.id,
        (t) => html`<li>
          <button aria-current=${this.selected === t.id ? 'true' : nothing} @click=${() => this.select(t.id)}>
            <span class="who">
              <pas-operator operator=${t.operator} compact></pas-operator>
              <span class="who-text"><span class="ref">${t.reference ?? t.id}</span><span class="meta">${formatPhone(t.phone)}</span></span>
            </span>
            <span class="money">
              <pas-amount .value=${t.amount} currency=${t.currency}></pas-amount>
              <span class="kind">${t.object === 'payout' ? 'Payout' : 'Payment'}</span>
            </span>
            <span class="state"><pas-status status=${t.status}></pas-status></span>
          </button>
        </li>`,
      )}
    </ol>`;
  }
}

defineOnce('pas-transaction-list', PasTransactionList);
