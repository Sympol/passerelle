import type { LabelUiModel } from './models/labelUiModel.js';
import { LabelField } from './variants/LabelField.js';

/** The label above a field or a group of choices. */
export function PasLabel({ model }: { model: LabelUiModel }) {
  return <LabelField model={model} />;
}
