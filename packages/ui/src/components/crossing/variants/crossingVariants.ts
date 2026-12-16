import type { CrossingUiModel } from '../models/crossingUiModel.js';
import { crossingPrimitive } from '../primitives/crossingPrimitive.js';

export const crossingStatus = (model: CrossingUiModel) => crossingPrimitive(model);
