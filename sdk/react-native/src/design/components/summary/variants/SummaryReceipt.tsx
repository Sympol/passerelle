import { View } from 'react-native';
import { useColors } from '../../../foundation/theme.js';
import { typeStyle, WEIGHT } from '../../../foundation/typography.js';
import { PasSize, PasSpace, PasTypeTokens } from '../../../tokens/tokens.generated.js';
import type { SummaryUiModel } from '../models/summaryUiModel.js';
import { HairlinePrimitive, SummaryRowPrimitive } from '../primitives/SummaryPrimitives.js';

export function SummaryReceipt({ model }: { model: SummaryUiModel }) {
  const c = useColors();
  const line = <HairlinePrimitive color={c.line} thickness={PasSize.divider} />;
  return (
    <View style={{ alignSelf: 'stretch' }}>
      {line}
      <View style={{ paddingVertical: PasSpace.s4 }}>
        {model.rows.map((row) => (
          <SummaryRowPrimitive
            key={row.label}
            label={row.label}
            value={row.value}
            labelStyle={[typeStyle(PasTypeTokens.caption), { color: c.textMuted }]}
            valueStyle={[
              row.style === 'number' ? typeStyle(PasTypeTokens.monoSmall) : typeStyle(PasTypeTokens.caption, WEIGHT.strong),
              { color: c.text },
            ]}
            gap={PasSpace.s4}
            paddingVertical={PasSpace.s3}
          />
        ))}
      </View>
      {line}
    </View>
  );
}
