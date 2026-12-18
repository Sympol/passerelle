// Measures the design rules on the real screens, so a gap off the scale or an edge a few pixels off fails
// the build instead of reaching a review. Each screen is opened in Chrome at a small phone, a phone and a
// desktop width, and tools/layout-audit.js reports what breaks a rule (docs/design/README.md, "Space").
//
//   npm run build && node tools/layout-check.mjs
//
// Needs Chrome: google-chrome, or the path in $CHROME. Exits with 1 and the list when a screen fails.
// With SHOTS=<dir>, it also saves each screen as it measured it.
import { spawn } from 'node:child_process';
import { createReadStream, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const audit = readFileSync(join(import.meta.dirname, 'layout-audit.js'), 'utf8');
const WIDTHS = [360, 390, 1440];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// The built site, served as Pages serves it.
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const site = createServer((req, res) => {
  const path = join(root, 'apps/site/dist', new URL(req.url, 'http://x').pathname);
  createReadStream(path).on('error', () => res.writeHead(404).end()).on('open', () => res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' })).pipe(res);
}).listen(8787);

// The simulator, with a day that shows every kind of row: paid, refused, waiting for the customer.
const sim = spawn(process.execPath, [join(root, 'packages/passerelle/dist/cli.js'), 'dev', '--port', '8786'], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((ready) => sim.stdout.on('data', (d) => String(d).includes('ready') && ready()));
const api = (path, body) =>
  fetch(`http://localhost:8786/v1/${path}`, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer sk_test_passerelle', 'content-type': 'application/json' }, body: body && JSON.stringify(body) }).then((r) => r.json());
let waiting;
for (const [amount, currency, phone, reference, operator] of [
  [15000, 'XAF', '+237670000000', 'CMD-1042'],
  [2500, 'XAF', '+237690000001', 'CMD-1043'],
  [7500, 'XOF', '+221770000000', 'CMD-1044', 'wave'],
  [12500, 'XOF', '+221770000009', 'CMD-1046', 'wave'],
]) waiting = await api('payments', { amount, currency, phone, reference, operator });
await wait(4000);

// Chrome, driven over its DevTools protocol.
const profile = mkdtempSync(join(tmpdir(), 'layout-check-'));
const chrome = spawn(process.env.CHROME ?? 'google-chrome', ['--headless=new', '--no-sandbox', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
process.on('exit', () => {
  sim.kill();
  chrome.kill();
}); // even when the check fails halfway
const endpoint = await new Promise((found) => chrome.stderr.on('data', (d) => /ws:\/\/\S+/.test(String(d)) && found(String(d).match(/ws:\/\/\S+/)[0])));
const ws = new WebSocket(endpoint);
await new Promise((open) => ws.addEventListener('open', open));
let id = 0;
const pending = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (!pending.has(m.id)) return;
  const { done, fail } = pending.get(m.id);
  pending.delete(m.id);
  m.error ? fail(new Error(m.error.message)) : done(m.result);
});
const send = (method, params = {}, sessionId) =>
  new Promise((done, fail) => {
    pending.set(++id, { done, fail });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
const run = async (session, expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, session)).result.value;

// The screens, and the states that only a click reaches: what to do, then what must be true after.
const OPEN = [`document.querySelector('pas-transaction-list').shadowRoot.querySelector('button').click()`, `document.querySelector('pas-sheet[side=right]').shadowRoot.querySelector('dialog').open`];
// A phone shows the chosen ending on one line that opens the 14 from below; a wider screen shows them all, with nothing to open.
const ENDINGS = [`document.querySelector('.ending-now').click()`, `innerWidth > 480 || document.querySelector('pas-sheet[side=bottom]').shadowRoot.querySelector('dialog').open`];
const SHOW_API = [`[...document.querySelectorAll('.receipt pas-button')].pop().shadowRoot.querySelector('button').click()`, `!!document.querySelector('.detail.wide')`];
const screens = [
  { name: 'playground', url: 'http://localhost:8787/playground.html' },
  { name: 'simulator', url: 'http://localhost:8786/' },
  { name: 'simulator, a payment open', url: 'http://localhost:8786/', steps: [OPEN] },
  { name: 'simulator, its API object', url: 'http://localhost:8786/', steps: [OPEN, SHOW_API] },
  { name: 'simulator, the endings', url: 'http://localhost:8786/', steps: [ENDINGS] },
  { name: 'customer page', url: waiting.next_action.url },
];

// First the check checks itself: a page with planted faults must show every one.
const planted = `<body style="margin:0;font:16px sans-serif"><div style="display:grid;gap:10px"><p style="margin:0">a</p><p style="margin:0">b</p></div>
<div style="width:100px"><div style="width:120px">c</div></div><div style="padding-left:3px">d</div><div>e</div>
<div style="background:#eee;padding:13px"><p style="margin:0">f</p><p style="margin:21px 0 0"></p></div></body>`;
screens.unshift({ name: 'planted faults', url: `data:text/html,${encodeURIComponent(planted)}`, expect: ['gap off the scale', 'spills out', 'almost aligned', 'lopsided'] });

const shots = process.env.SHOTS && resolve(process.env.SHOTS);
if (shots) mkdirSync(shots, { recursive: true });
let failed = 0;
for (const screen of screens) {
  for (const width of WIDTHS) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    await send('Emulation.setDeviceMetricsOverride', { width, height: width < 768 ? 844 : 900, deviceScaleFactor: 1, mobile: width < 768 }, sessionId);
    await send('Page.navigate', { url: screen.url }, sessionId);
    await wait(500);
    await run(sessionId, `new Promise((r) => (document.readyState === 'complete' ? r() : addEventListener('load', r))).then(() => document.fonts.ready).then(() => 0)`);
    await wait(800);
    let reached = true;
    for (const [action, check] of screen.steps ?? []) {
      await run(sessionId, `(${action}, 0)`);
      await wait(1200);
      reached &&= await run(sessionId, check);
    }
    const findings = reached ? await run(sessionId, audit) : [{ rule: 'state not reached', where: screen.name, detail: 'a click did not open what it should' }];
    if (shots) {
      const { data } = await send('Page.captureScreenshot', { captureBeyondViewport: false }, sessionId);
      writeFileSync(join(shots, `${screen.name.replaceAll(/\W+/g, '-')}-${width}.png`), Buffer.from(data, 'base64'));
    }
    if (screen.expect) {
      const missed = screen.expect.filter((rule) => !findings.some((f) => f.rule === rule));
      if (missed.length) throw new Error(`the check no longer sees: ${missed.join(', ')}`);
      await send('Target.closeTarget', { targetId });
      break;
    }
    if (findings.length) {
      failed += findings.length;
      console.log(`\n${screen.name} at ${width}px`);
      for (const f of findings) console.log(`  ${f.rule}: ${f.where} (${f.detail})`);
    } else console.log(`${screen.name} at ${width}px: passes`);
    await send('Target.closeTarget', { targetId });
  }
}

ws.close();
chrome.kill();
await new Promise((gone) => chrome.once('exit', gone));
sim.kill();
site.close();
// Chrome's helper processes can still write to the profile after Chrome exits. A folder left in tmp is no
// finding: the check never fails on its cleanup.
try {
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
} catch {
  console.log(`(could not remove ${profile})`);
}
if (failed) {
  console.log(`\n${failed} findings. The rules: docs/design/README.md, "Space".`);
  process.exit(1);
}
