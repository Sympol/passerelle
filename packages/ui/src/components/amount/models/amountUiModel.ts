export type AmountSize = 'body' | 'lead' | 'title' | 'headline' | 'display-s' | 'display-m' | 'display-l';

/** An amount ready to read: the figures ("15 000") and the unit beside them ("FCFA"). */
export type AmountUiModel = {
  readonly kind: 'display';
  readonly figures: string;
  readonly unit: string;
  /** Read by screen readers in place of both. */
  readonly label: string;
};
