import type { TextStyle } from 'react-native';
import { bolder, typeStyle } from '../../../foundation/typography.js';
import { type PasserelleColors, PasTypeTokens } from '../../../tokens/tokens.generated.js';
import type { PasTextStyle, PasTextTone } from '../models/textUiModel.js';

export function resolveTextStyle(style: PasTextStyle, emphasis: boolean): TextStyle {
  const token = style === 'leadStrong' ? { ...PasTypeTokens.lead, weight: PasTypeTokens.title.weight } : PasTypeTokens[style];
  return typeStyle(token, emphasis ? bolder(token.weight) : token.weight);
}

export function toneColor(tone: PasTextTone, c: PasserelleColors): string {
  return { normal: c.text, muted: c.textMuted, danger: c.danger, pending: c.pending }[tone];
}
