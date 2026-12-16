// The three layers of every component (ADR 0009), checked on the sources.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(import.meta.dirname, '../src/components');
const entries = readdirSync(root, { withFileTypes: true });
/** One look and no choice to make, so nothing to resolve: one file each. */
const FLAT = ['icon.ts', 'logo.ts'];

describe('three layers', () => {
  it('keeps every component in its folder, except icon and logo', () => {
    assert.deepEqual(entries.filter((e) => e.isFile()).map((e) => e.name).sort(), FLAT);
  });
  for (const { name } of entries.filter((e) => e.isDirectory())) {
    const files = (layer) => readdirSync(join(root, name, layer)).map((f) => [f, readFileSync(join(root, name, layer, f), 'utf8')]);
    it(`${name}: entry, model, variants and primitives`, () => {
      assert.ok(existsSync(join(root, name, `Pas${name[0].toUpperCase()}${name.slice(1)}.ts`)), 'entry file');
      for (const layer of ['models', 'variants', 'primitives']) assert.ok(files(layer).length, layer);
    });
    it(`${name}: tokens only in variants/*.styles.ts, semantic colours only`, () => {
      const styles = files('variants').filter(([f]) => f.endsWith('.styles.ts'));
      const others = [...files('models'), ...files('primitives'), ...files('variants').filter(([f]) => !f.endsWith('.styles.ts'))];
      for (const [f, code] of others) assert.doesNotMatch(code, /--pas-/, f);
      for (const [f, code] of styles) assert.doesNotMatch(code, /--pas-color-(ink|paper|cobalt|green|red|slate)-\d|#[0-9a-f]{3,8}\b|rgba?\(/i, f);
    });
    it(`${name}: no custom element among the layers`, () => {
      for (const layer of ['variants', 'primitives']) for (const [f, code] of files(layer)) assert.doesNotMatch(code, /defineOnce|LitElement/, f);
    });
  }
});
