import type { OperatorMarkUiModel } from './models/operatorMarkUiModel.js';
import { OperatorMarkLogo, OperatorMarkNeutral } from './variants/OperatorMarkVariants.js';

/** The mark of a mobile money operator. */
export function PasOperatorMark({ model }: { model: OperatorMarkUiModel }) {
  return model.kind === 'logo' ? <OperatorMarkLogo brand={model.brand} /> : <OperatorMarkNeutral brand={model.brand} raised={model.raised} />;
}
