import type { OperatorMarkUiModel } from '../../operatorMark/models/operatorMarkUiModel.js';

/** One operator the customer can pick. */
export interface OperatorOptionUiModel {
  readonly label: string;
  readonly mark: OperatorMarkUiModel;
}

/** The operators, two per row; the chosen one carries a cobalt ring. */
export type OperatorChoiceUiModel = {
  readonly kind: 'grid';
  readonly options: readonly OperatorOptionUiModel[];
  readonly selectedIndex: number | null;
  /** `true` by default. */
  readonly enabled?: boolean;
};
