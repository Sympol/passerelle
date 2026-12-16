import type { SummaryUiModel } from './models/summaryUiModel.js';
import { SummaryReceipt } from './variants/SummaryReceipt.js';

/** A short receipt of what happened. */
export function PasSummary({ model }: { model: SummaryUiModel }) {
  return <SummaryReceipt model={model} />;
}
