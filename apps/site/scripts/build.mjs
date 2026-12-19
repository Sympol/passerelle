// Static site: plain HTML pages + one bundled script and stylesheet. Deployed to GitHub Pages.
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENARIOS } from '@nativia/passerelle-simulator';
import { build } from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist');

// The home page shows every ending of the simulator: a new one must get its stop and its words.
const numbers = SCENARIOS.map((s) => s.suffix).join();
for (const [file, pattern] of [['apps/site/src/index.html', /name="dial" value="(\d{4})"/g], ['packages/ui/src/endings.ts', /^ {2}'(\d{4})':/gm]]) {
  const shown = [...readFileSync(join(root, '../..', file), 'utf8').matchAll(pattern)].map((m) => m[1]).join();
  if (shown !== numbers) throw new Error(`${file} shows ${shown}, the simulator has ${numbers}`);
}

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
// Each address carries the hash of its file, so a returning visitor never sees a new page with the old styles.
const versioned = (path) => `${path}?v=${createHash('sha256').update(readFileSync(join(out, path))).digest('hex').slice(0, 8)}`;
for (const f of readdirSync(join(root, 'src'))) {
  if (f.endsWith('.html')) writeFileSync(join(out, f), readFileSync(join(root, 'src', f), 'utf8').replace(/(?<=(?:href|src)=")assets\/[\w-]+\.(?:css|js)(?=")/g, versioned));
  if (f.endsWith('.svg') || f.endsWith('.png')) copyFileSync(join(root, 'src', f), join(out, f));
}
// Photos (see src/images/CREDITS.md for their licence and authors).
cpSync(join(root, 'src/images'), join(out, 'images'), { recursive: true });
// The payment sheet in the SDK section: the iOS SDK's own screenshot, so the site never shows an old one.
copyFileSync(join(root, '../../sdk/ios/screenshots/filled.png'), join(out, 'images/sheet-filled.png'));
console.log('site: built dist/');
