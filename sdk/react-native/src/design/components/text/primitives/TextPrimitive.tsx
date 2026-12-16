import { useEffect } from 'react';
import { AccessibilityInfo, Platform, type StyleProp, Text, type TextStyle } from 'react-native';

export interface TextPrimitiveProps {
  text: string;
  style: StyleProp<TextStyle>;
  heading?: boolean;
  announce?: boolean;
}

/**
 * Text that breaks where every other SDK breaks it: as many words as fit on each line, without
 * Android's balancing (iOS does not move words either, as React Native asks it not to).
 */
export function TextPrimitive({ text, style, heading, announce }: TextPrimitiveProps) {
  useEffect(() => {
    // Android reads live regions by itself.
    if (announce && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(text);
  }, [announce, text]);
  return (
    <Text
      style={style}
      textBreakStrategy="simple"
      accessibilityRole={heading ? 'header' : undefined}
      accessibilityLiveRegion={announce ? 'polite' : undefined}
    >
      {text}
    </Text>
  );
}
