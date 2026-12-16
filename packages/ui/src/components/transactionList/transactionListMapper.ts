import { formatPhone } from '../../internal/format.js';
import type { Status } from '../status/models/statusUiModel.js';
import type { TransactionListUiModel } from './models/transactionListUiModel.js';

/** A transaction as the API gives it. */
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

export function toTransactionListUiModel(transactions: readonly ListTransaction[], { empty, selected }: { empty: string; selected?: string }): TransactionListUiModel {
  if (!transactions.length) return { kind: 'empty', text: empty };
  return {
    kind: 'rows',
    rows: transactions.map((t) => ({
      id: t.id,
      operator: t.operator,
      title: t.reference ?? t.id,
      detail: formatPhone(t.phone),
      amount: t.amount,
      currency: t.currency,
      kindLabel: t.object === 'payout' ? 'Payout' : 'Payment',
      status: t.status,
      selected: selected === t.id,
    })),
  };
}
