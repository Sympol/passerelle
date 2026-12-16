export type StatVariant = 'plain' | 'inverse';

/** The question a figure answers. The figure itself comes from the slot. */
export type StatUiModel = {
  readonly kind: 'figure';
  readonly label: string;
  readonly hint?: string;
};
