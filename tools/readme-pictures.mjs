// Draws the pictures shown in the READMEs from today's screens, so none of them shows an old screen
// and nobody redraws one by hand. The Website workflow runs it on each push to main, after the build,
// and publishes them with the site:
//
//   node tools/readme-pictures.mjs <site>/readme [Android screens]
//
// The banner, the dashboard and the simulated payment page come from the built site and a simulator;
// each SDK's payment sheet from the screens its tests draw. The Android ones are not in git: they are
// an artifact of the Android workflow, and without them the published Android picture stays.
// Needs Chrome: google-chrome, or the path in $CHROME.
import { execFile, spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const root = resolve(import.meta.dirname, '..');
const [out, android] = process.argv.slice(2).map((p) => resolve(p));
if (!out) throw new Error('usage: node tools/readme-pictures.mjs <out dir> [Android screens]');
mkdirSync(out, { recursive: true });
const published = 'https://nativia-co.github.io/passerelle/readme/';

// Asynchronous: the site below is served from this process while Chrome reads it.
const shoot = async (url, file, width, height, scale) => {
  const args = ['--headless', '--no-sandbox', '--hide-scrollbars', `--window-size=${width},${height}`, `--force-device-scale-factor=${scale}`];
  await promisify(execFile)(process.env.CHROME ?? 'google-chrome', [...args, '--virtual-time-budget=5000', `--screenshot=${join(out, file)}`, url]);
  console.log(file);
};

// The built site, served as Pages serves it: its scripts are modules, which file:// does not run.
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const site = createServer((req, res) => {
  const path = join(root, 'apps/site/dist', new URL(req.url, 'http://x').pathname);
  createReadStream(path).on('error', () => res.writeHead(404).end()).on('open', () => res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' })).pipe(res);
}).listen(8789);
await shoot('http://localhost:8789/banner.html', 'banner.png', 1280, 640, 2);
await shoot('http://localhost:8789/banner.html', 'social-preview.png', 1280, 640, 1); // GitHub's own preview: Settings > Social preview
site.close();

// The simulator, with the day the dashboard picture tells: three paid, one refused, one waiting for its customer.
const sim = spawn(process.execPath, [join(root, 'packages/passerelle/dist/cli.js'), 'dev', '--port', '8788'], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((ready) => sim.stdout.on('data', (d) => String(d).includes('ready') && ready()));
const api = (path, body) =>
  fetch(`http://localhost:8788/v1/${path}`, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer sk_test_passerelle', 'content-type': 'application/json' }, body: body && JSON.stringify(body) }).then((r) => r.json());
let waiting;
for (const [amount, currency, phone, reference, operator] of [
  [15000, 'XAF', '+237670000000', 'CMD-1042'],
  [2500, 'XAF', '+237690000001', 'CMD-1043'], // 0001: balance too low
  [7500, 'XOF', '+221770000000', 'CMD-1044', 'wave'],
  [5000, 'XAF', '+237690000005', 'CMD-1045'],
  [12500, 'XOF', '+221770000009', 'CMD-1046', 'wave'], // 0009: waits for the customer
]) waiting = await api('payments', { amount, currency, phone, reference, operator });
for (let i = 0; i < 40 && (await api('payments')).data.filter((p) => p.status === 'pending').length > 1; i++) await new Promise((r) => setTimeout(r, 250));
await shoot('http://localhost:8788', 'dashboard.png', 1280, 800, 2);
await shoot(waiting.next_action.url, 'checkout.png', 390, 844, 2);
sim.kill();

// Each SDK's sheet: the bottom of four phone screens side by side, on the page background.
const pages = mkdtempSync(join(tmpdir(), 'readme-'));
const strip = async (file, screens) => {
  const page = join(pages, `${file}.html`);
  writeFileSync(page, `<!doctype html><link rel="stylesheet" href="${pathToFileURL(join(root, 'packages/tokens/dist/tokens.css'))}">
<style>body { margin: 0; padding: var(--pas-space-7); display: flex; gap: var(--pas-space-7); background: var(--pas-color-bg) }
div { width: 390px; height: 690px; overflow: hidden; display: flex; align-items: flex-end } img { width: 100% }</style>
${screens.map((s) => `<div><img src="${pathToFileURL(s)}"></div>`).join('')}`);
  await shoot(pathToFileURL(page).href, file, 1730, 758, 1);
};
const sheet = ['choose', 'waiting', 'paid', 'dark'];
for (const sdk of ['ios', 'flutter', 'react-native']) await strip(`${sdk}-sheet.png`, sheet.map((s) => join(root, 'sdk', sdk, 'screenshots', `${s}.png`)));
if (android && existsSync(android)) await strip('android-sheet.png', ['10-operateurs', '4-attente', '5-paye', '11-operateurs-sombre'].map((s) => join(android, `${s}.png`)));
else {
  const res = await fetch(`${published}android-sheet.png`);
  if (res.ok) writeFileSync(join(out, 'android-sheet.png'), Buffer.from(await res.arrayBuffer()));
  console.log(`android-sheet.png: no Android screens, ${res.ok ? 'kept the published one' : `none published (${res.status})`}`);
}
