import { type StyleProp, Text, type TextStyle, View, type ViewStyle } from 'react-native';

export function BadgePrimitive({ text, textStyle, style }: { text: string; textStyle: StyleProp<TextStyle>; style: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <Text style={textStyle}>{text}</Text>
    </View>
  );
}
