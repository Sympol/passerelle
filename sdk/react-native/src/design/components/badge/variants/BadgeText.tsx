import { useColors } from '../../../foundation/theme.js';
import { typeStyle } from '../../../foundation/typography.js';
import { PasShapes, PasSpace, PasTypeTokens } from '../../../tokens/tokens.generated.js';
import type { BadgeUiModel } from '../models/badgeUiModel.js';
import { BadgePrimitive } from '../primitives/BadgePrimitive.js';

export function BadgeText({ model }: { model: BadgeUiModel }) {
  const c = useColors();
  const tone = {
    pending: { color: c.pending, backgroundColor: c.pendingSurface },
    success: { color: c.success, backgroundColor: c.successSurface },
    danger: { color: c.danger, backgroundColor: c.dangerSurface },
  }[model.tone ?? 'pending'];
  return (
    <BadgePrimitive
      text={model.text}
      textStyle={[typeStyle(PasTypeTokens.mono), { color: tone.color }]}
      style={[PasShapes.badge, { backgroundColor: tone.backgroundColor, paddingHorizontal: PasSpace.s5, paddingVertical: PasSpace.s3 }]}
    />
  );
}
