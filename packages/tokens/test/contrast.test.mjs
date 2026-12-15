import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';

// Resolved values, as shipped (run `npm run build` first; `npm test` does).
const tokens = JSON.parse(readFileSync(new URL('../dist/tokens.json', import.meta.url), 'utf8'));

// WCAG 2.2 relative luminance and contrast ratio.
const channel = (c) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
};
const ratio = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// [foreground, background, minimum]. 4.5 for text, 3 for borders of controls and focus rings.
const PAIRS = [
  ['colorText', 'colorBg', 4.5],
  ['colorText', 'colorSurface', 4.5],
  ['colorTextMuted', 'colorBg', 4.5],
  ['colorTextMuted', 'colorSurface', 4.5],
  ['colorTextMuted', 'colorSurfaceSunken', 4.5],
  ['colorOnPrimary', 'colorPrimary', 4.5],
  ['colorOnSecondary', 'colorSecondary', 4.5],
  ['colorSuccess', 'colorSuccessSurface', 4.5],
  ['colorPending', 'colorPendingSurface', 4.5],
  ['colorDanger', 'colorDangerSurface', 4.5],
  ['colorInfo', 'colorInfoSurface', 4.5],
  ['colorSuccess', 'colorSurface', 4.5],
  ['colorDanger', 'colorSurface', 4.5],
  ['colorCodeText', 'colorCodeBg', 4.5],
  ['colorCodeMuted', 'colorCodeBg', 4.5],
  ['colorCodeAccent', 'colorCodeBg', 4.5],
  ['colorControlBorder', 'colorSurface', 3],
  ['colorFocus', 'colorBg', 3],
  ['colorBrand', 'colorBg', 3],
  ['colorPrimary', 'colorBg', 3],
];

describe('contrast (WCAG AA)', () => {
  const out = tokens;
  for (const theme of ['light', 'dark']) {
    for (const [fg, bg, min] of PAIRS) {
      it(`${theme}: ${fg} on ${bg} >= ${min}`, () => {
        const r = ratio(out[theme][fg], out[theme][bg]);
        assert.ok(r >= min, `${r.toFixed(2)} < ${min} (${out[theme][fg]} on ${out[theme][bg]})`);
      });
    }
  }
});
