export type PasBadgeTone = 'pending' | 'success' | 'danger';

/** A short status in a tinted badge, e.g. a countdown. */
export type BadgeUiModel = {
  readonly kind: 'text';
  readonly text: string;
  /** `pending` by default. */
  readonly tone?: PasBadgeTone;
};
