import type { OperatorChoiceUiModel } from './models/operatorChoiceUiModel.js';
import { OperatorChoiceGrid } from './variants/OperatorChoiceGrid.js';

/** The operators to pay with. `onOptionSelected` receives the tapped index. */
export function PasOperatorChoice(props: { model: OperatorChoiceUiModel; onOptionSelected: (index: number) => void }) {
  return <OperatorChoiceGrid {...props} />;
}
