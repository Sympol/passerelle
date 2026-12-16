import type { SurfaceUiModel } from '../models/surfaceUiModel.js';
import { surfacePrimitive } from '../primitives/surfacePrimitive.js';

export const surfaceBlock = (model: SurfaceUiModel) => surfacePrimitive(model);
