import type { TextStyle } from 'react-native';
import { type PasTypeToken, PasTypeTokens } from '../tokens/tokens.generated.js';

const LEXEND: Record<number, string> = { 400: 'Lexend-Regular', 500: 'Lexend-Medium', 600: 'Lexend-SemiBold', 700: 'Lexend-Bold' };
const MONO: Record<number, string> = { 400: 'MartianMono-Regular', 500: 'MartianMono-Medium' };

/**
 * A type token as a style. Each weight is its own font family: React Native finds it under the
 * same name on iOS and Android, and never draws a fake bold over it.
 */
export function typeStyle(token: PasTypeToken, weight: number = token.weight): TextStyle {
  return {
    fontFamily: (token.mono ? MONO : LEXEND)[weight],
    fontSize: token.size,
    lineHeight: token.lineHeight,
    letterSpacing: token.tracking * token.size,
    includeFontPadding: false,
  };
}

/** One weight up, e.g. an error under a field. */
export const bolder = (weight: number): number => Math.min(weight + 100, 700);

export const WEIGHT = { medium: PasTypeTokens.field.weight, strong: PasTypeTokens.button.weight } as const;
