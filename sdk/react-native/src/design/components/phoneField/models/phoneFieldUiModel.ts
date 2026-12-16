/** A phone number field with its calling code inside the well. */
export type PhoneFieldUiModel = {
  readonly kind: 'national';
  readonly label: string;
  /** "+237". */
  readonly prefix: string;
  /** The national number, digits only. */
  readonly digits: string;
  /** How to space the digits while typing: [1, 2, 2, 2, 2] shows "6 70 00 00 00". */
  readonly groups: readonly number[];
  readonly accessibilityLabel: string;
  readonly hint?: string | null;
  /** Shown instead of the hint, in red, and the field nudges once. */
  readonly error?: string | null;
  /** `true` by default. */
  readonly enabled?: boolean;
};
