import type { AmountUiModel } from '../models/amountUiModel.js';
import { amountPrimitive } from '../primitives/amountPrimitive.js';

export const amountDisplay = (model: AmountUiModel) => amountPrimitive(model);
