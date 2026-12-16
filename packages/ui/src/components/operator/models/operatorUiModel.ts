/** An operator: its own logo, or Passerelle's neutral mark in its colour. */
export type OperatorUiModel = {
  /** `logo` falls back to the neutral mark for operators without one. */
  readonly kind: 'logo' | 'neutral';
  /** Its API id, e.g. `mtn_momo`. */
  readonly brand: string;
  readonly name: string;
  /** CSS colour of the neutral mark. */
  readonly color: string;
  /** The mark alone: the name stays for screen readers. */
  readonly compact: boolean;
};
