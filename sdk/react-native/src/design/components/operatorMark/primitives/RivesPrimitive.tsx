import { Animated, type ColorValue, PixelRatio, View } from 'react-native';

/** Radii of the two banks for a symbol 1 wide: 1/phi and 1/phi squared. */
const MAJOR = 0.618;
const MINOR = 0.382;

type Animatable<T> = T | Animated.AnimatedInterpolation<string | number>;

export interface RivesPrimitiveProps {
  width: number;
  major: Animatable<ColorValue>;
  minor: Animatable<ColorValue>;
  minorOpacity?: Animated.Value;
  /** How far the minor bank moved away, in points. */
  minorShift?: Animated.AnimatedInterpolation<number>;
}

/**
 * Les deux rives, the Passerelle symbol: two quarter discs on a golden rectangle, touching at
 * one point, the moment of the payment. A square with one full corner is a quarter disc, so the
 * symbol needs no SVG library.
 */
export function RivesPrimitive({ width, major, minor, minorOpacity, minorShift }: RivesPrimitiveProps) {
  // On whole pixels, so both banks stand on the same line.
  const r = PixelRatio.roundToNearestPixel(width * MAJOR);
  const q = PixelRatio.roundToNearestPixel(width * MINOR);
  return (
    <View style={{ width, height: r, flexDirection: 'row', alignItems: 'flex-end' }}>
      <Animated.View style={{ width: r, height: r, borderTopRightRadius: r, backgroundColor: major }} />
      <Animated.View style={[minorOpacity && { opacity: minorOpacity }, minorShift && { transform: [{ translateX: minorShift }] }]}>
        <Animated.View style={{ width: q, height: q, borderTopLeftRadius: q, backgroundColor: minor }} />
      </Animated.View>
    </View>
  );
}
