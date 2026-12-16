import type { CrossingUiModel } from './models/crossingUiModel.js';
import { CrossingStatus } from './variants/CrossingStatus.js';

/** Les deux rives as a status, in the one 890 ms motion of the system. */
export function PasCrossing({ model }: { model: CrossingUiModel }) {
  return <CrossingStatus model={model} />;
}
