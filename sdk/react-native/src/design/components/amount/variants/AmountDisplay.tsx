import { useColors } from '../../../foundation/theme.js';
import { typeStyle, WEIGHT } from '../../../foundation/typography.js';
import { PasSize, PasSpace, PasTypeTokens } from '../../../tokens/tokens.generated.js';
import type { AmountUiModel } from '../models/amountUiModel.js';
import { AmountPrimitive } from '../primitives/AmountPrimitive.js';

export function AmountDisplay({ model }: { model: AmountUiModel }) {
  const c = useColors();
  return (
    <AmountPrimitive
      figures={model.figures}
      unit={model.unit}
      label={model.accessibilityLabel}
      figuresStyle={[typeStyle(PasTypeTokens.amount), { color: c.text }]}
      figuresSize={PasTypeTokens.amount.size}
      unitStyle={[typeStyle(PasTypeTokens.lead, WEIGHT.medium), { color: c.textMuted }]}
      gap={PasSpace.s4}
      unitLift={PasSize.unitGap}
    />
  );
}
