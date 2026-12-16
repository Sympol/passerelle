import type { TextUiModel } from './models/textUiModel.js';
import { TextPlain } from './variants/TextPlain.js';

/** Text in the system's type scale and tones. */
export function PasText({ model }: { model: TextUiModel }) {
  return <TextPlain model={model} />;
}
