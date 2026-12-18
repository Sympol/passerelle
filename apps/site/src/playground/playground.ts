/**
 * The API playground: the real engine, simulator and HTTP API handler of Passerelle, bundled
 * for the browser. Requests never leave the page; webhooks are shown instead of being sent.
 */
import { Engine, OPERATORS, type PasserelleEvent, type Transaction } from '@nativia/passerelle-core';
import { handleApiRequest } from '@nativia/passerelle-server/api';
import { ScenarioWebhookPublisher, SimulatedNetwork, simulatorRoutes } from '@nativia/passerelle-simulator';
import { ENDINGS, endingLabel, fitRows, type PasChoice, type PasSheet } from '@nativia/passerelle-ui';
import { fromHash, type SharedRequest, toHash } from './share';

const API_KEY = 'sk_test_playground';

const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const root = $('[data-playground]');
if (root) start();

function start() {
  const events = $<HTMLOListElement>('[data-events]');
  const network = new SimulatedNetwork({ confirmDelayMs: 3_000, slowDelayMs: 20_000, timeoutMs: 15_000, statusOutageMs: 8_000 });
  const engine = new Engine({
    connectors: network.connectors(OPERATORS),
    publishers: [new ScenarioWebhookPublisher({ publish: (e) => showEvent(e) }, 300, 15_000)],
    pollIntervalMs: 1_000,
    maxPollIntervalMs: 3_000,
    expireAfterMs: 5 * 60_000,
  });
  const api = { engine, apiKey: API_KEY, routes: simulatorRoutes({ network, engine }) };

  const method = $<HTMLSelectElement>('[data-method]');
  const path = $<HTMLInputElement>('[data-path]');
  const key = $<HTMLInputElement>('[data-key]');
  const body = $<HTMLTextAreaElement>('[data-body]');
  const bodyWrap = $('[data-body-wrap]');
  const res = $('[data-response]');
  const code = $('[data-code]');
  const took = $('[data-took]');
  const live = $('[data-live]');
  let scenario = '0000';
  let last: Transaction | null = null;
  // The address follows the request only once a link has been read: the first sync must not replace it.
  let ready = false;

  const PRESETS: Record<string, () => { m: 'GET' | 'POST'; p: string; b?: object; key?: boolean }> = {
    create: () => ({
      m: 'POST',
      p: '/v1/payments',
      b: { amount: 15000, currency: 'XAF', phone: `+237670${scenario.padStart(6, '0')}`, reference: 'order-1042', description: 'Boutique Akwa' },
      key: true,
    }),
    get: () => ({ m: 'GET', p: `/v1/payments/${last?.id ?? 'pay_…'}` }),
    refresh: () => ({ m: 'POST', p: `/v1/payments/${last?.id ?? 'pay_…'}/refresh` }),
    refund: () => ({ m: 'POST', p: `/v1/payments/${last?.id ?? 'pay_…'}/refunds`, b: { amount: 5000, reason: 'Article returned' }, key: true }),
    checkout: () => ({ m: 'GET', p: `/v1/checkout/${last?.id ?? 'pay_…'}` }),
    list: () => ({ m: 'GET', p: '/v1/payments?limit=5' }),
    operators: () => ({ m: 'GET', p: '/v1/operators' }),
  };

  // The test card, as in the simulator: the endpoint and the ending are tiles, never a menu.
  const NAMES: Record<string, string> = { create: 'Create a payment', get: 'Get it', refresh: 'Refresh', checkout: 'Customer view', refund: 'Refund', list: 'List', operators: 'Operators' };
  const presets = $<PasChoice>('[data-presets]');
  // The 14 endings, one to a row with their names, in a list that scrolls inside the card. A phone has no room for
  // fourteen: one line says the chosen ending and opens them all in a sheet from below.
  const endings = $<PasChoice>('[data-scenarios]');
  const sheetEndings = $<PasChoice>('[data-scenarios-sheet]');
  const sheet = $<PasSheet>('[data-endings-sheet]');
  const endingNow = $('[data-ending-now]');
  const note = $('[data-scenario-note]');
  const sendButton = $('[data-send]');
  let chosen = 'create';
  for (const list of [endings, sheetEndings]) {
    list.innerHTML = Object.keys(ENDINGS).map((n) => `<pas-ending slot="${n}" suffix="${n}" named></pas-ending>`).join('');
    list.addEventListener('pas-choose', (e) => {
      scenario = (e as CustomEvent<{ value: string }>).detail.value;
      preset('create');
    });
  }
  presets.addEventListener('pas-choose', (e) => preset((e as CustomEvent<{ value: string }>).detail.value));
  // Opened, the sheet puts the focus on the chosen ending (autofocus in the page), not on its close button.
  endingNow.addEventListener('click', () => { sheet.open = true; });
  // In the sheet the arrow keys move the choice without closing it: a tap (a click with a count) closes it once the
  // ring has moved to the row (the fast duration, 130ms), and Enter closes it at once.
  sheetEndings.addEventListener('click', (e) => { if (e.detail > 0) setTimeout(() => sheet.close(), 130); });
  sheetEndings.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    sheet.close();
  });
  // The list fits the screen (fitRows): measured once laid out, and when the window changes.
  const fit = () => fitRows(endings, $('.pg-bench'));
  addEventListener('resize', fit);
  requestAnimationFrame(fit);

  function preset(name: string) {
    const r = PRESETS[name]!();
    chosen = name;
    method.value = r.m;
    path.value = r.p;
    body.value = r.b ? JSON.stringify(r.b, null, 2) : '';
    key.value = r.key ? `key-${Math.random().toString(36).slice(2, 10)}` : '';
    presets.model = { kind: 'named', label: 'Endpoint', value: name, corner: 'start', options: Object.entries(NAMES).map(([value, label]) => ({ value, label })) };
    const model = { kind: 'icons', label: 'How it ends', value: scenario, corner: 'start', options: Object.keys(ENDINGS).map((value) => ({ value, label: endingLabel(value) })) } as const;
    endings.model = model;
    sheetEndings.model = model;
    endingNow.querySelector('pas-ending')!.setAttribute('suffix', scenario);
    endingNow.setAttribute('aria-label', `How it ends: ${endingLabel(scenario)} Choose one of the ${Object.keys(ENDINGS).length}.`);
    const ending = ENDINGS[scenario]!;
    note.dataset.tone = ending.tone;
    const [text, event] = note.children;
    text!.textContent = ending.text;
    event!.textContent = ending.event;
    sync();
  }

  /** The line above the tiles and the button say what the request does: its verb and path, the number it calls. */
  function sync() {
    bodyWrap.hidden = method.value !== 'POST';
    body.rows = Math.max(3, body.value.split('\n').length);
    $('[data-endpoint]').textContent = `${method.value} ${path.value.split('?')[0]}`;
    // As in the simulator, the last 4 digits stand apart: they are the ending chosen above.
    sendButton.innerHTML = chosen === 'create' ? `Send to <span class="pg-number">+237 670 00 ${scenario}</span>` : 'Send request';
    if (ready) remember();
  }

  // A reload keeps the request: it lives in the address, without adding a step to the history. It is written once
  // typing pauses: Safari refuses more than about a hundred address changes in a few seconds.
  let writing: ReturnType<typeof setTimeout> | undefined;
  function remember() {
    clearTimeout(writing);
    writing = setTimeout(() => {
      try {
        history.replaceState(history.state, '', `${location.pathname}${location.search}${toHash(shared())}`);
      } catch {
        // The address stays as it was; "Copy link" still gives the request.
      }
    }, 300);
  }

  method.addEventListener('change', sync);
  path.addEventListener('input', sync);
  key.addEventListener('input', sync);
  body.addEventListener('input', sync);

  /** The request as it stands in the editor, with the tiles chosen. */
  function shared(): SharedRequest {
    return { endpoint: chosen, scenario, method: method.value === 'POST' ? 'POST' : 'GET', path: path.value, key: key.value, body: body.value };
  }

  /** Opens the request of a link: its tiles first, then the editor as it was. A broken or old link changes nothing. */
  function openLink(hash: string): boolean {
    const r = fromHash(hash, Object.keys(PRESETS), Object.keys(ENDINGS));
    if (!r) return false;
    scenario = r.scenario;
    preset(r.endpoint);
    method.value = r.method;
    path.value = r.path;
    key.value = r.key;
    body.value = r.body;
    sync();
    return true;
  }
  // A link pasted in a tab already open on the playground.
  addEventListener('hashchange', () => openLink(location.hash));

  async function send() {
    const t0 = performance.now();
    const r = await handleApiRequest(api, {
      method: method.value,
      url: path.value.trim(),
      headers: { authorization: `Bearer ${API_KEY}`, ...(key.value.trim() ? { 'idempotency-key': key.value.trim() } : {}) },
      body: method.value === 'POST' ? body.value : undefined,
    });
    took.textContent = `${Math.max(1, Math.round(performance.now() - t0))} ms`;
    code.textContent = `${r.status} ${REASONS[r.status] ?? ''}${r.headers['idempotent-replayed'] ? ' · replayed' : ''}`.trim();
    code.dataset.tone = r.status < 300 ? 'ok' : r.status < 500 ? 'warn' : 'ko';
    res.innerHTML = highlight(JSON.stringify(r.body, null, 2));
    const tx = r.body as Transaction;
    if (r.status < 300 && tx && typeof tx === 'object' && 'object' in tx && tx.object === 'payment') follow(tx);
  }

  $('[data-send]').addEventListener('click', () => void send());
  copyButton($('[data-curl]'), () => {
    const lines = [`curl -X ${method.value} http://localhost:8787${path.value.trim()}`, `  -H "Authorization: Bearer sk_test_passerelle"`];
    if (key.value.trim()) lines.push(`  -H "Idempotency-Key: ${key.value.trim()}"`);
    if (method.value === 'POST' && body.value.trim()) lines.push(`  -d '${JSON.stringify(JSON.parse(body.value))}'`);
    return lines.join(' \\\n');
  });
  // The link opens this request in another tab or on another phone, ready to send.
  copyButton($('[data-share]'), () => `${location.origin}${location.pathname}${toHash(shared())}`);
  root.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') void send();
  });

  // The payment being followed: its status changes live, as the engine polls the simulator.
  function follow(tx: Transaction) {
    last = tx;
    live.hidden = false;
    draw(tx);
  }
  function draw(tx: Transaction) {
    $('[data-live-id]').textContent = tx.id;
    $('[data-live-status]').setAttribute('status', tx.status);
    $('[data-live-crossing]').setAttribute('state', tx.status);
    $('[data-live-detail]').textContent = tx.failure_code ?? (tx.operator_reference ? `operator reference ${tx.operator_reference}` : 'operator reference unknown yet');
  }
  engine.onEvent((e) => {
    if (e.data.id === last?.id) draw(e.data);
  });
  // A lost answer (scenario 0010) is recovered without any event: keep the card in step.
  setInterval(async () => {
    if (last?.status !== 'pending') return;
    const now = await engine.get(last.id);
    last = now;
    draw(now);
  }, 1_000);

  function showEvent(e: PasserelleEvent) {
    events.querySelector('[data-empty]')?.remove();
    const li = document.createElement('li');
    const when = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    // A row as in the simulator: the event and its id, the status, the time. Open it for the signed body.
    li.innerHTML = `<details><summary><span class="what"><code>${e.type}</code><span>${e.id}</span></span><span class="answer" data-tone="${e.data.status}">${e.data.status}</span><time>${when}</time></summary><pre class="code">${highlight(JSON.stringify(e, null, 2))}</pre></details>`;
    events.prepend(li);
  }

  preset('create');
  openLink(location.hash);
  ready = true;
  if (location.hash.startsWith('#req=')) sync();
}

/** "Copied" with a check stays 1.6s after the last click: a second click restarts the wait, it never cuts it short. */
function copyButton(button: HTMLElement, text: () => string) {
  const label = button.innerHTML;
  let copied: ReturnType<typeof setTimeout> | undefined;
  button.addEventListener('click', async () => {
    const ok = await navigator.clipboard?.writeText(text()).then(
      () => true,
      () => false,
    );
    clearTimeout(copied);
    button.innerHTML = ok ? '<pas-icon slot="start" name="check"></pas-icon>Copied' : 'Copy failed';
    copied = setTimeout(() => {
      button.innerHTML = label;
    }, 1_600);
  });
}

const REASONS: Record<number, string> = { 200: 'OK', 201: 'Created', 400: 'Bad Request', 401: 'Unauthorized', 404: 'Not Found', 409: 'Conflict', 502: 'Bad Gateway' };

/** Escapes, then colours keys and strings the way the site's code blocks do. */
function highlight(json: string): string {
  const esc = json.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return esc.replace(/("(?:\\.|[^"\\])*")(\s*:)?/g, (_m, str: string, colon?: string) => (colon ? `<span class="k">${str}</span>${colon}` : `<span class="s">${str}</span>`));
}
