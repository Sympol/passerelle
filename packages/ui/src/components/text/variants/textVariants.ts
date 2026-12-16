import type { TextUiModel } from '../models/textUiModel.js';
import { textPrimitive } from '../primitives/textPrimitive.js';

export const textPlain = ({ tag, variant, numeric }: TextUiModel) => textPrimitive({ tag, classes: `${variant} ${numeric ? 'numeric' : ''}` });
