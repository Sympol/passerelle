import { useColors } from '../../../foundation/theme.js';
import type { TextUiModel } from '../models/textUiModel.js';
import { TextPrimitive } from '../primitives/TextPrimitive.js';
import { resolveTextStyle, toneColor } from './textStyling.js';

export function TextPlain({ model }: { model: TextUiModel }) {
  const c = useColors();
  const { text, style = 'body', tone = 'normal', align, heading, announce, emphasis = false } = model;
  return (
    <TextPrimitive
      text={text}
      style={[resolveTextStyle(style, emphasis), { color: toneColor(tone, c) }, align === 'center' && { textAlign: 'center' }]}
      heading={heading}
      announce={announce}
    />
  );
}
