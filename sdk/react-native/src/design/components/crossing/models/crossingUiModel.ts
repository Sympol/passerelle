/**
 * Where the crossing stands. Waiting: the minor bank breathes. Joined: green. Parted: red, the
 * banks apart. Faded: grey.
 */
export type PasCrossingState = 'waiting' | 'joined' | 'parted' | 'faded';

/** The Passerelle symbol as a status. */
export type CrossingUiModel = {
  readonly kind: 'status';
  readonly state: PasCrossingState;
  readonly accessibilityLabel: string;
};
