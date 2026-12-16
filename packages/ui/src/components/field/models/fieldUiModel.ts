/** What surrounds a native control. The control itself comes from the slot. */
export type FieldUiModel = {
  readonly kind: 'control';
  readonly label: string;
  /** Shown inside the field before the value, e.g. "+237". */
  readonly leading?: string;
  /** Shown inside the field after the value, e.g. "FCFA". */
  readonly trailing?: string;
  /** Under the field: the error when there is one, the hint otherwise. Empty hides it. */
  readonly note: string;
  readonly invalid: boolean;
};
