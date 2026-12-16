import type { BadgeUiModel } from './models/badgeUiModel.js';
import { BadgeText } from './variants/BadgeText.js';

/** A short status in a tinted badge. */
export function PasBadge({ model }: { model: BadgeUiModel }) {
  return <BadgeText model={model} />;
}
