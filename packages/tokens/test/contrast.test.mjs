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

/** What the eye sees of "rgba(255, 255, 255, 0.82)" on a background: a plain hex colour. */
const flatten = (fg, bg) => {
  if (fg.startsWith('#')) return fg;
  const [r, g, b, a] = fg.match(/[\d.]+/g).map(Number);
  const under = Number.parseInt(bg.slice(1), 16);
  const mixed = [r, g, b].map((c, i) => Math.round(c * a + ((under >> (16 - 8 * i)) & 255) * (1 - a)));
  return `#${mixed.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
};

// [foreground, background, minimum]. 4.5 for text, 3 for borders of controls and focus rings.
const PAIRS = [
  ['colorText', 'colorBg', 4.5],
  ['colorText', 'colorSurface', 4.5],
  ['colorTextMuted', 'colorBg', 4.5],
  ['colorTextMuted', 'colorSurface', 4.5],
  ['colorTextMuted', 'colorSurfaceSunken', 4.5],
  ['colorTextInverse', 'colorSurfaceInverse', 4.5],
  ['colorTextInverseMuted', 'colorSurfaceInverse', 4.5],
  ['colorTextInverseMuted', 'colorPrimary', 4.5],
  ...['Success', 'Pending', 'Danger', 'Info', 'Focus'].map((s) => [`color${s}Inverse`, 'colorSurfaceInverse', 4.5]),
  ['colorBrandInverse', 'colorSurfaceInverse', 3],
  // Glass on an inverse surface: everything that can sit on it.
  ...['OnSurface', 'OnSurfaceMuted', 'Success', 'Pending', 'Danger', 'Info', 'Focus'].map((s) => [`color${s}`, 'colorGlassInverse', 4.5]),
  // A surface inside an inverse one goes back to these.
  ...['', 'Sunken'].flatMap((s) => [['colorOnSurface', `colorSurface${s}`, 4.5], ['colorOnSurfaceMuted', `colorSurface${s}`, 4.5]]),
  ...['Success', 'Pending', 'Danger', 'Info'].flatMap((s) => [['colorOnSurface', `color${s}Surface`, 4.5], ['colorOnSurfaceMuted', `color${s}Surface`, 4.5]]),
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
        const ground = flatten(out[theme][bg], out[theme].colorSurfaceInverse);
        const r = ratio(flatten(out[theme][fg], ground), ground);
        assert.ok(r >= min, `${r.toFixed(2)} < ${min} (${out[theme][fg]} on ${out[theme][bg]})`);
      });
    }
  }
});
