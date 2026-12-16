import { Fragment } from 'react';
import { type StyleProp, Text, type TextStyle, useWindowDimensions, View } from 'react-native';

/**
 * Width of the narrow space between digit groups ("15 000"), in em of the figures. Martian Mono
 * has no narrow no-break space, so the gap is laid out here rather than left to whichever
 * fallback font the platform picks: every SDK draws the same amount.
 */
const GROUP_GAP_EM = 0.3;

export interface AmountPrimitiveProps {
  figures: string;
  unit: string;
  label: string;
  figuresStyle: StyleProp<TextStyle>;
  figuresSize: number;
  unitStyle: StyleProp<TextStyle>;
  gap: number;
  /** How far the unit sits above the bottom of the figures. */
  unitLift: number;
}

/** The figures, then the unit beside them. */
export function AmountPrimitive({ figures, unit, label, figuresStyle, figuresSize, unitStyle, gap, unitLift }: AmountPrimitiveProps) {
  const { fontScale } = useWindowDimensions();
  return (
    <View accessible accessibilityLabel={label} style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
      {figures.split(' ').map((group, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: groups have no identity but their place.
        <Fragment key={i}>
          {i > 0 && <View style={{ width: figuresSize * fontScale * GROUP_GAP_EM }} />}
          <Text style={figuresStyle}>{group}</Text>
        </Fragment>
      ))}
      <Text style={[unitStyle, { marginLeft: gap, marginBottom: unitLift }]}>{unit}</Text>
    </View>
  );
}
