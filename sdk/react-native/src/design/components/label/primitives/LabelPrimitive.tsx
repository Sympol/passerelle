import { Animated, type StyleProp, type TextStyle } from 'react-native';
import { useAnimatedColor } from '../../../foundation/motion.js';

export function LabelPrimitive({ text, style, color, gap }: { text: string; style: StyleProp<TextStyle>; color: string; gap: number }) {
  return <Animated.Text style={[style, { color: useAnimatedColor(color), marginBottom: gap }]}>{text}</Animated.Text>;
}
