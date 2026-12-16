import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, type EasingFunction } from 'react-native';
import { PasDuration, PasEaseOut } from '../tokens/tokens.generated.js';

/** The one easing of the system: fast start, long soft landing. */
export const easeOut: EasingFunction = Easing.bezier(...PasEaseOut);
/** Starts and lands softly: the crossing and its breathing. */
export const easeInOut: EasingFunction = Easing.bezier(0.4, 0, 0.2, 1);

/** Whether the user asked the system to remove animations. */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => mounted && setReduce(v));
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
  return reduce;
}

/** A colour that moves to its new value each time `color` changes. */
export function useAnimatedColor(color: string, duration: number = PasDuration.fast, easing: EasingFunction = easeOut) {
  const still = useReduceMotion();
  const shown = useRef(color);
  const { progress, value } = useMemo(() => {
    const progress = new Animated.Value(shown.current === color ? 1 : 0);
    return { progress, value: progress.interpolate({ inputRange: [0, 1], outputRange: [shown.current, color] }) };
  }, [color]);
  useEffect(() => {
    shown.current = color;
    const animation = Animated.timing(progress, { toValue: 1, duration: still ? 0 : duration, easing, useNativeDriver: false });
    animation.start();
    return () => animation.stop();
  }, [color, progress, still, duration, easing]);
  return value;
}
