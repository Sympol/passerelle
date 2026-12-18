import type { Ending } from '../../../endings.js';

/** One ending of the simulator, drawn small with its 4 digits, and its title when `named`: the face of an outcome tile. */
export type EndingUiModel = {
  readonly kind: 'mark';
  /** The last 4 digits of the number, e.g. "0004". */
  readonly suffix: string;
  readonly ending: Ending;
  /** In a row with its title, rather than in a tile with only its digits. */
  readonly named: boolean;
};
