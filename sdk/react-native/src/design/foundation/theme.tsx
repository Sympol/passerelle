import { createContext, type ReactNode, useContext } from 'react';
import { useColorScheme } from 'react-native';
import { darkColors, lightColors, PasAlpha, type PasserelleColors } from '../tokens/tokens.generated.js';

const ColorsContext = createContext<PasserelleColors | null>(null);

/** Gives the design system its colours. Without it, or without `colors`, they follow the system theme. */
export function PasserelleTheme({ colors, children }: { colors?: PasserelleColors; children: ReactNode }) {
  const inherited = useContext(ColorsContext);
  return <ColorsContext.Provider value={colors ?? inherited}>{children}</ColorsContext.Provider>;
}

export function useColors(): PasserelleColors {
  const system = useColorScheme() === 'dark' ? darkColors : lightColors;
  return useContext(ColorsContext) ?? system;
}

/** The same `#RRGGBB` colour at another opacity. */
export const withAlpha = (color: string, alpha: number): string =>
  color.slice(0, 7) + Math.round(alpha * 255).toString(16).padStart(2, '0');

/** The field well: a tint of the text colour, so it reads on any surface. */
export const wellColor = (c: PasserelleColors): string => withAlpha(c.text, PasAlpha.well);
