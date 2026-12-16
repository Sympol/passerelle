import type { StatUiModel } from '../models/statUiModel.js';
import { statPrimitive } from '../primitives/statPrimitive.js';

export const statFigure = (model: StatUiModel) => statPrimitive(model);
