export type Status = 'pending' | 'unconfirmed' | 'succeeded' | 'failed' | 'expired';

/** A transaction status in a word. The slot replaces the word. */
export type StatusUiModel = {
  readonly kind: 'badge';
  readonly status: Status;
  readonly text: string;
};
