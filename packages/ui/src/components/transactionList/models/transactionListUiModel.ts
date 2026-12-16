import type { Status } from '../../status/models/statusUiModel.js';

/** One line of the list: who, how much, what happened. */
export interface TransactionRowUiModel {
  readonly id: string;
  readonly operator: string;
  readonly title: string;
  readonly detail: string;
  /** In the smallest unit, as `pas-amount` takes it. */
  readonly amount: number;
  readonly currency: string;
  readonly kindLabel: string;
  readonly status: Status;
  readonly selected: boolean;
}

/** Transactions as rows people scan, or a line when there is none. */
export type TransactionListUiModel =
  | { readonly kind: 'empty'; readonly text: string }
  | { readonly kind: 'rows'; readonly rows: readonly TransactionRowUiModel[] };
