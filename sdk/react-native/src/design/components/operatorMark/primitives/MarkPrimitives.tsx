import { Image, type ImageSourcePropType, StyleSheet, View, type ViewStyle } from 'react-native';
import { RivesPrimitive } from './RivesPrimitive.js';

/** An image tile clipped to `corners`, with an optional hairline `border`. */
export function LogoTilePrimitive({ source, size, corners, border }: { source: ImageSourcePropType; size: number; corners: ViewStyle; border?: string }) {
  return (
    <View style={[{ width: size, height: size, overflow: 'hidden' }, corners]}>
      <Image source={source} style={{ width: size, height: size }} accessible={false} />
      {border && <View style={[StyleSheet.absoluteFill, corners, { borderWidth: 1, borderColor: border }]} />}
    </View>
  );
}

/** The symbol in one colour on a tile. */
export function SymbolTilePrimitive({ color, tile, size, corners }: { color: string; tile: string; size: number; corners: ViewStyle }) {
  return (
    <View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center', backgroundColor: tile }, corners]}>
      <RivesPrimitive width={size * 0.618} major={color} minor={color} />
    </View>
  );
}
