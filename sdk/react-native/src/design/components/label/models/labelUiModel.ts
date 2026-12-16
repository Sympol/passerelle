/** A field's state, which colours its label. */
export type PasFieldState = 'idle' | 'focused' | 'error';

/** The short label above a field or a group of choices. */
export type LabelUiModel = {
  readonly kind: 'field';
  readonly text: string;
  /** `idle` by default. */
  readonly state?: PasFieldState;
};
