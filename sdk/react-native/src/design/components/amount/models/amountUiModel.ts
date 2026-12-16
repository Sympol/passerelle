/** An amount to pay: the figures already formatted, the unit beside them. */
export type AmountUiModel = {
  readonly kind: 'display';
  /** "15 000". */
  readonly figures: string;
  /** "FCFA". */
  readonly unit: string;
  readonly accessibilityLabel: string;
};
