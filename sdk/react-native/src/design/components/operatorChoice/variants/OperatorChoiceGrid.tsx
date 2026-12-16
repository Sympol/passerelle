import { View } from 'react-native';
import { useColors, wellColor, withAlpha } from '../../../foundation/theme.js';
import { typeStyle, WEIGHT } from '../../../foundation/typography.js';
import { PasShapes, PasSize, PasSpace, PasTypeTokens } from '../../../tokens/tokens.generated.js';
import { PasOperatorMark } from '../../operatorMark/PasOperatorMark.js';
import type { OperatorChoiceUiModel } from '../models/operatorChoiceUiModel.js';
import { ChoiceTilePrimitive } from '../primitives/ChoiceTilePrimitive.js';

export function OperatorChoiceGrid({ model, onOptionSelected }: { model: OperatorChoiceUiModel; onOptionSelected: (index: number) => void }) {
  const c = useColors();
  const tile = (index: number) => {
    const option = model.options[index];
    if (!option) return <View style={{ flex: 1 }} />;
    const on = index === model.selectedIndex;
    return (
      <ChoiceTilePrimitive
        label={option.label}
        labelStyle={[typeStyle(PasTypeTokens.field, on ? WEIGHT.strong : WEIGHT.medium), { color: c.text }]}
        leading={<PasOperatorMark model={option.mark} />}
        selected={on}
        enabled={model.enabled ?? true}
        background={on ? c.surface : wellColor(c)}
        ring={on ? c.focus : withAlpha(c.focus, 0)}
        ringWidth={PasSize.ringFocus}
        corners={PasShapes.input}
        style={{ minHeight: PasSize.control, gap: PasSpace.s4, paddingHorizontal: PasSpace.s5, paddingVertical: PasSpace.s3 }}
        onPress={() => onOptionSelected(index)}
      />
    );
  };
  const rows = Array.from({ length: Math.ceil(model.options.length / 2) }, (_, row) => row * 2);
  return (
    <View accessibilityRole="radiogroup" style={{ gap: PasSpace.s4 }}>
      {rows.map((first) => (
        <View key={first} style={{ flexDirection: 'row', gap: PasSpace.s4 }}>
          {tile(first)}
          {tile(first + 1)}
        </View>
      ))}
    </View>
  );
}
