import { useEffect, useRef } from 'react';
import { Animated, View } from 'react-native';
import { easeInOut, useAnimatedColor, useReduceMotion } from '../../../foundation/motion.js';
import { RivesPrimitive } from '../../operatorMark/primitives/RivesPrimitive.js';

/** The minor bank moves away by 8% of the width. */
const SHIFT = 0.08;

export interface CrossingPrimitiveProps {
  major: string;
  minor: string;
  parted: boolean;
  breathing: boolean;
  breatheLow: number;
  width: number;
  changeMs: number;
  breatheMs: number;
  label: string;
}

/** The symbol drawn with resolved colours, animating from what it showed before. */
export function CrossingPrimitive({ major, minor, parted, breathing, breatheLow, width, changeMs, breatheMs, label }: CrossingPrimitiveProps) {
  const still = useReduceMotion();
  const breath = useRef(new Animated.Value(1)).current;
  const shift = useRef(new Animated.Value(parted ? 1 : 0)).current;

  useEffect(() => {
    if (!breathing || still) {
      breath.setValue(1);
      return;
    }
    const half = (toValue: number) => Animated.timing(breath, { toValue, duration: breatheMs, easing: easeInOut, useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([half(breatheLow), half(1)]));
    loop.start();
    return () => loop.stop();
  }, [breathing, still, breath, breatheLow, breatheMs]);

  useEffect(() => {
    Animated.timing(shift, { toValue: parted ? 1 : 0, duration: still ? 0 : changeMs, easing: easeInOut, useNativeDriver: true }).start();
  }, [parted, still, shift, changeMs]);

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label}>
      <RivesPrimitive
        width={width}
        major={useAnimatedColor(major, changeMs, easeInOut)}
        minor={useAnimatedColor(minor, changeMs, easeInOut)}
        minorOpacity={breath}
        minorShift={shift.interpolate({ inputRange: [0, 1], outputRange: [0, width * SHIFT] })}
      />
    </View>
  );
}
