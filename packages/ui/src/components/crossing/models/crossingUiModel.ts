export type CrossingState = 'idle' | 'pending' | 'unconfirmed' | 'succeeded' | 'failed' | 'expired';

/** The Passerelle symbol as a status. */
export type CrossingUiModel = {
  readonly kind: 'status';
  /** Accessible name. */
  readonly label: string;
};
