// Static site: plain HTML pages + one bundled script and stylesheet. Deployed to GitHub Pages.
import { copyFileSync, cpSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist');
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'assets'), { recursive: true });

await build({
  entryPoints: { site: join(root, 'src/main.ts'), playground: join(root, 'src/playground/playground.ts'), 'site-styles': join(root, 'src/styles.css') },
  outdir: join(out, 'assets'),
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  loader: { '.woff2': 'file', '.woff': 'empty' },
  assetNames: '[name]-[hash]',
  // The playground runs the real engine in the browser: node:crypto gets a small shim.
  alias: { 'node:crypto': join(root, 'src/playground/node-crypto.ts') },
  logLevel: 'warning',
});
renameSync(join(out, 'assets/site-styles.css'), join(out, 'assets/site.css'));
for (const f of readdirSync(join(root, 'src'))) if (f.endsWith('.html') || f.endsWith('.svg') || f.endsWith('.png')) copyFileSync(join(root, 'src', f), join(out, f));
// Photos (see src/images/CREDITS.md for their licence and authors).
cpSync(join(root, 'src/images'), join(out, 'images'), { recursive: true });
// The payment sheet in the SDK section: the iOS SDK's own screenshots, so the site never shows an old one.
for (const n of ['filled', 'waiting', 'paid']) copyFileSync(join(root, '../../sdk/ios/screenshots', `${n}.png`), join(out, 'images', `sheet-${n}.png`));
console.log('site: built dist/');
