import type { EndingUiModel } from '../models/endingUiModel.js';
import { endingPrimitive } from '../primitives/endingPrimitive.js';

export const endingMark = (model: EndingUiModel) => endingPrimitive(model);
