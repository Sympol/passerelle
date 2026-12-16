import { type StyleProp, Text, type TextStyle, View } from 'react-native';

export interface SummaryRowPrimitiveProps {
  label: string;
  value: string;
  labelStyle: StyleProp<TextStyle>;
  valueStyle: StyleProp<TextStyle>;
  gap: number;
  paddingVertical: number;
}

export function SummaryRowPrimitive({ label, value, labelStyle, valueStyle, gap, paddingVertical }: SummaryRowPrimitiveProps) {
  return (
    <View accessible style={{ flexDirection: 'row', justifyContent: 'space-between', gap, paddingVertical }}>
      <Text style={labelStyle}>{label}</Text>
      <Text style={[valueStyle, { flexShrink: 1, textAlign: 'right' }]}>{value}</Text>
    </View>
  );
}

export function HairlinePrimitive({ color, thickness }: { color: string; thickness: number }) {
  return <View style={{ height: thickness, backgroundColor: color }} />;
}
