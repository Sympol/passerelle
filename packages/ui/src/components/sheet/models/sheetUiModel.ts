export type SheetSide = 'right' | 'bottom' | 'center';

/** A panel over the page. Its content comes from the slot. */
export type SheetUiModel = {
  readonly kind: 'panel';
  /** Heading of the panel, also its accessible name. The `heading` slot replaces it. */
  readonly heading: string;
  readonly closeLabel: string;
};
