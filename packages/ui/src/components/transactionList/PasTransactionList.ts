import { LitElement } from 'lit';
import { defineOnce } from '../../internal/define.js';
import { base } from '../../internal/styles.js';
import { transactionListLayout } from './primitives/transactionListPrimitive.js';
import { type ListTransaction, toTransactionListUiModel } from './transactionListMapper.js';
import { transactionListStyles } from './variants/transactionList.styles.js';
import { transactionListEmpty, transactionListRows } from './variants/transactionListVariants.js';

/**
 * Transactions as a list people scan: who, how much, what happened. Selecting a row opens details.
 *
 * @fires pas-select - detail: { id }
 */
export class PasTransactionList extends LitElement {
  static override properties = { transactions: { attribute: false }, empty: {}, selected: {} };
  static override styles = [base, transactionListLayout, transactionListStyles];
  declare transactions: ListTransaction[];
  declare empty: string;
  declare selected: string | undefined;

  constructor() {
    super();
    this.transactions = [];
    this.empty = 'No transaction yet.';
  }

  private get model() {
    return toTransactionListUiModel(this.transactions, { empty: this.empty, selected: this.selected });
  }

  private select(id: string) {
    this.selected = id;
    this.dispatchEvent(new CustomEvent('pas-select', { detail: { id }, bubbles: true, composed: true }));
  }

  override render() {
    const { model } = this;
    return model.kind === 'empty' ? transactionListEmpty(model) : transactionListRows(model, (id) => this.select(id));
  }
}

defineOnce('pas-transaction-list', PasTransactionList);
