import { html } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import type { TransactionListUiModel } from '../models/transactionListUiModel.js';
import { emptyPrimitive, listPrimitive, rowPrimitive } from '../primitives/transactionListPrimitive.js';
import '../../amount/PasAmount.js';
import '../../operator/PasOperator.js';
import '../../status/PasStatus.js';

export const transactionListEmpty = ({ text }: Extract<TransactionListUiModel, { kind: 'empty' }>) => emptyPrimitive({ text });

export const transactionListRows = ({ rows }: Extract<TransactionListUiModel, { kind: 'rows' }>, onSelect: (id: string) => void) =>
  listPrimitive({
    rows: repeat(
      rows,
      (r) => r.id,
      (r) =>
        rowPrimitive({
          mark: html`<pas-operator operator=${r.operator} compact></pas-operator>`,
          title: r.title,
          detail: r.detail,
          amount: html`<pas-amount .value=${r.amount} currency=${r.currency}></pas-amount>`,
          kindLabel: r.kindLabel,
          state: html`<pas-status status=${r.status}></pas-status>`,
          current: r.selected,
          onClick: () => onSelect(r.id),
        }),
    ),
  });
