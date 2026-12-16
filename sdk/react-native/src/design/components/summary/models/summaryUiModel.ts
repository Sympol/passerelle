export interface SummaryRowUiModel {
  readonly label: string;
  readonly value: string;
  /** How the value reads: a word in bold, or a number in mono. `strong` by default. */
  readonly style?: 'strong' | 'number';
}

/** A short receipt: rows of label and value between two hairlines. */
export type SummaryUiModel = {
  readonly kind: 'receipt';
  readonly rows: readonly SummaryRowUiModel[];
};
