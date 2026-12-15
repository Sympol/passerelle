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
      ol { list-style: none; margin: 0; padding: 0; display: grid; }
      li + li { border-top: 1px solid var(--pas-color-line); }
      button {
        all: unset; box-sizing: border-box; width: 100%; cursor: pointer;
        display: grid; grid-template-columns: minmax(0, 1.618fr) minmax(0, 1fr) auto; align-items: center; gap: var(--pas-space-5);
        padding: var(--pas-space-5) var(--pas-space-4); border-radius: var(--pas-radius-button);
        transition: background-color var(--pas-duration-fast) var(--pas-easing-out);
      }
      button:hover, button[aria-current='true'] { background: var(--pas-color-surface-sunken); }
      button:focus-visible { outline: 2px solid var(--pas-color-focus); outline-offset: 0; }
      .who { display: flex; align-items: center; gap: var(--pas-space-5); min-width: 0; }
      .who-text { display: grid; min-width: 0; }
      .ref { font-weight: var(--pas-font-weight-semibold); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .meta { font-size: var(--pas-font-size-caption); color: var(--pas-color-text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .money { display: grid; justify-items: end; }
      .kind { font-size: var(--pas-font-size-caption); color: var(--pas-color-text-muted); }
      .empty { padding: var(--pas-space-8) 0; text-align: center; color: var(--pas-color-text-muted); }
      @media (max-width: 610px) { button { grid-template-columns: minmax(0, 1fr) auto; } pas-status { grid-column: 1 / -1; } }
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
            <pas-status status=${t.status}></pas-status>
          </button>
        </li>`,
      )}
    </ol>`;
  }
}

defineOnce('pas-transaction-list', PasTransactionList);
