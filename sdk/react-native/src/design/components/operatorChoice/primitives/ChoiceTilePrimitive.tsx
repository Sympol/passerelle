import type { ReactNode } from 'react';
import { Animated, Pressable, type StyleProp, StyleSheet, Text, type TextStyle, type ViewStyle } from 'react-native';
import { useAnimatedColor } from '../../../foundation/motion.js';

export interface ChoiceTilePrimitiveProps {
  label: string;
  labelStyle: StyleProp<TextStyle>;
  leading: ReactNode;
  selected: boolean;
  enabled: boolean;
  background: string;
  ring: string;
  ringWidth: number;
  corners: ViewStyle;
  style: StyleProp<ViewStyle>;
  onPress: () => void;
}

/** A selectable tile: a leading view, a gap, then the label. The ring is drawn over it and takes no room. */
export function ChoiceTilePrimitive({ label, labelStyle, leading, selected, enabled, background, ring, ringWidth, corners, style, onPress }: ChoiceTilePrimitiveProps) {
  const backgroundColor = useAnimatedColor(background);
  const borderColor = useAnimatedColor(ring);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      aria-checked={selected}
      aria-disabled={!enabled}
      disabled={!enabled}
      onPress={onPress}
      style={[{ flex: 1, flexDirection: 'row', alignItems: 'center' }, style]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, corners, { backgroundColor }]} />
      {leading}
      <Text style={[labelStyle, { flex: 1 }]} textBreakStrategy="simple">
        {label}
      </Text>
      <Animated.View style={[StyleSheet.absoluteFill, corners, { borderWidth: ringWidth, borderColor }]} />
    </Pressable>
  );
}
