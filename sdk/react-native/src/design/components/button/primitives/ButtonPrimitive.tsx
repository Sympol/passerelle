import { Pressable, type StyleProp, Text, type TextStyle, type ViewStyle } from 'react-native';

export interface ButtonPrimitiveProps {
  label: string;
  labelStyle: StyleProp<TextStyle>;
  enabled: boolean;
  disabledOpacity: number;
  style: StyleProp<ViewStyle>;
  onPress: () => void;
}

/** A tappable surface with a centred label. */
export function ButtonPrimitive({ label, labelStyle, enabled, disabledOpacity, style, onPress }: ButtonPrimitiveProps) {
  return (
    <Pressable
      accessibilityRole="button"
      aria-disabled={!enabled}
      disabled={!enabled}
      onPress={onPress}
      style={[{ justifyContent: 'center' }, style, !enabled && { opacity: disabledOpacity }]}
    >
      <Text style={[labelStyle, { textAlign: 'center' }]}>{label}</Text>
    </Pressable>
  );
}
