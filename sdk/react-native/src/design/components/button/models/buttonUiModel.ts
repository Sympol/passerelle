/** A button. Primary: the one main action. Secondary: its mirror. Quiet: text only, for a way out. */
export type ButtonUiModel = {
  readonly kind: 'primary' | 'secondary' | 'quiet';
  readonly label: string;
  /** `true` by default. */
  readonly enabled?: boolean;
};
