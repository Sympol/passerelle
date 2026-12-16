import { useColors } from '../../../foundation/theme.js';
import { typeStyle } from '../../../foundation/typography.js';
import { PasSpace, PasTypeTokens } from '../../../tokens/tokens.generated.js';
import type { LabelUiModel } from '../models/labelUiModel.js';
import { LabelPrimitive } from '../primitives/LabelPrimitive.js';

/** Cobalt on focus, red on error. */
export function LabelField({ model }: { model: LabelUiModel }) {
  const c = useColors();
  const color = { idle: c.text, focused: c.focus, error: c.danger }[model.state ?? 'idle'];
  return <LabelPrimitive text={model.text} style={typeStyle(PasTypeTokens.label)} color={color} gap={PasSpace.s4} />;
}
