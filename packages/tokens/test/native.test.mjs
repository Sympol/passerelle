import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { argb, dart, kotlin, OUTPUTS, reactNative, swift, tokens } from '../scripts/build-native.mjs';

describe('native tokens', () => {
  const t = tokens();
  it('converts colours to ARGB', () => {
    assert.equal(argb('#1D4EF5'), '0xFF1D4EF5');
    assert.equal(argb('rgba(20, 24, 29, 0.36)'), '0x5C14181D');
  });
  it('gives both themes the same colours', () => {
    assert.deepEqual(
      t.colors.light.map(([k]) => k),
      t.colors.dark.map(([k]) => k),
    );
  });
  for (const [lang, render] of [
    ['dart', dart],
    ['swift', swift],
    ['kotlin', kotlin],
    ['reactNative', reactNative],
  ]) {
    it(`the committed ${lang} file is up to date (run node scripts/build-native.mjs)`, (ctx) => {
      if (!existsSync(OUTPUTS[lang])) return ctx.skip('SDK not present');
      assert.equal(readFileSync(OUTPUTS[lang], 'utf8'), render(t));
    });
  }
});
