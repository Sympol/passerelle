import type { AmountUiModel } from './models/amountUiModel.js';
import { AmountDisplay } from './variants/AmountDisplay.js';

/** "15 000 FCFA": the figures in Martian Mono, the unit smaller and muted. */
export function PasAmount({ model }: { model: AmountUiModel }) {
  return <AmountDisplay model={model} />;
}
