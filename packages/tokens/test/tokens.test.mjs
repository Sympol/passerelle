import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { build, flatten, resolve } from '../scripts/build.mjs';

describe('design tokens', () => {
  const out = build();
  it('resolves every reference', () => {
    assert.doesNotMatch(out.css, /\{[a-z]+\./);
  });
  it('defines the same semantic tokens in light and dark', () => {
    assert.deepEqual(Object.keys(out.light).sort(), Object.keys(out.dark).sort());
  });
  it('exposes semantic tokens as CSS variables', () => {
    assert.match(out.css, /--pas-color-surface: #FFFFFF;/);
    assert.match(out.css, /\[data-theme='dark'\]/);
    assert.match(out.css, /--pas-radius-card: 21px;/);
    assert.match(out.css, /--pas-shape-card: 21px 21px 21px 8px;/);
  });
  it('rejects unknown references', () => {
    assert.throws(() => resolve('{color.nope}', [flatten({ color: { a: { $value: '#000' } } })]), /Unknown token/);
  });
});
