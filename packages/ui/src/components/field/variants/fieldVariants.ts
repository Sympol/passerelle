import type { FieldUiModel } from '../models/fieldUiModel.js';
import { fieldPrimitive } from '../primitives/fieldPrimitive.js';

export const fieldControl = ({ leading = '', trailing = '' }: FieldUiModel) => fieldPrimitive({ leading, trailing });
