import { type ReactNode, useEffect, useRef } from 'react';
import { Animated, Easing, type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import { useAnimatedColor, useReduceMotion } from '../../../foundation/motion.js';

export interface WellPrimitiveProps {
  background: string;
  ring: string;
  ringWidth: number;
  corners: ViewStyle;
  style: StyleProp<ViewStyle>;
  /** Shakes the well once each time it becomes true. */
  nudge: boolean;
  nudgeDistance: number;
  nudgeMs: number;
  children: ReactNode;
}

/** A soft well: background and ring animate between states. The ring is drawn over it and takes no room. */
export function WellPrimitive({ background, ring, ringWidth, corners, style, nudge, nudgeDistance, nudgeMs, children }: WellPrimitiveProps) {
  const still = useReduceMotion();
  const shake = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!nudge || still) return;
    shake.setValue(0);
    Animated.timing(shake, { toValue: 1, duration: nudgeMs, easing: Easing.linear, useNativeDriver: true }).start();
  }, [nudge, still, shake, nudgeMs]);
  const translateX = shake.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0, -nudgeDistance, nudgeDistance, -nudgeDistance / 3, 0],
  });
  return (
    <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', transform: [{ translateX }] }, style]}>
      <Animated.View style={[StyleSheet.absoluteFill, corners, { backgroundColor: useAnimatedColor(background) }]} />
      {children}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, corners, { borderWidth: ringWidth, borderColor: useAnimatedColor(ring) }]} />
    </Animated.View>
  );
}
