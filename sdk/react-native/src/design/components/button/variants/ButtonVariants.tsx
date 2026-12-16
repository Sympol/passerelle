import { useColors } from '../../../foundation/theme.js';
import { typeStyle } from '../../../foundation/typography.js';
import { PasAlpha, PasShapes, PasSize, PasSpace, PasTypeTokens } from '../../../tokens/tokens.generated.js';
import type { ButtonUiModel } from '../models/buttonUiModel.js';
import { ButtonPrimitive } from '../primitives/ButtonPrimitive.js';

interface ButtonVariantProps {
  model: ButtonUiModel;
  onPress: () => void;
}

/** Fills the width. Primary: minor corner top left. Secondary: its mirror, bottom right. */
export function ButtonFilled({ model, onPress }: ButtonVariantProps) {
  const c = useColors();
  const primary = model.kind === 'primary';
  return (
    <ButtonPrimitive
      label={model.label}
      labelStyle={[typeStyle(PasTypeTokens.button), { color: primary ? c.onPrimary : c.onSecondary }]}
      enabled={model.enabled ?? true}
      disabledOpacity={PasAlpha.disabled}
      style={[
        primary ? PasShapes.button : PasShapes.buttonSecondary,
        { alignSelf: 'stretch', minHeight: PasSize.control, paddingHorizontal: PasSpace.s6, backgroundColor: primary ? c.primary : c.secondary },
      ]}
      onPress={onPress}
    />
  );
}

export function ButtonQuiet({ model, onPress }: ButtonVariantProps) {
  const c = useColors();
  return (
    <ButtonPrimitive
      label={model.label}
      labelStyle={[typeStyle(PasTypeTokens.button), { color: c.textMuted }]}
      enabled={model.enabled ?? true}
      disabledOpacity={PasAlpha.disabled}
      style={{ alignSelf: 'center', padding: PasSpace.s4 }}
      onPress={onPress}
    />
  );
}
