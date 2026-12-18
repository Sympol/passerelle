import type { EndingUiModel } from '../models/endingUiModel.js';
import { endingPrimitive } from '../primitives/endingPrimitive.js';

/** The title without its full stop: a name, not a sentence. */
export const endingMark = ({ suffix, ending, named }: EndingUiModel) =>
  endingPrimitive({ suffix, ending, name: named ? ending.title.replace(/\.$/, '') : undefined });
