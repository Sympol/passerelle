/** The developer dashboard of the simulator (local only: it holds the test API key). */
import '@nativia/passerelle-ui/define';
import type { CheckoutTransaction, ChoiceUiModel, ListTransaction } from '@nativia/passerelle-ui';
import { ENDINGS, endingLabel, fitRows, OPERATORS } from '@nativia/passerelle-ui';
import { html, nothing, render } from 'lit';
import { currentTheme, poll, toggleTheme } from './shared.js';

interface Tx extends ListTransaction, CheckoutTransaction {
  status: ListTransaction['status'];
  next_action: { type: 'redirect'; url: string } | null;
  failure_message: string | null;
  updated_at: string;
  expires_at: string;
}
interface Delivery { event_id: string; event_type: string; url: string; attempt: number; status: number | null; error: string | null; at: string }

const KEY: string = (window as unknown as { __PASSERELLE__?: { apiKey: string } }).__PASSERELLE__?.apiKey ?? 'sk_test_passerelle';

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, { ...init, headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json', ...(init.headers ?? {}) } });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
  return body as T;
}

const PREFIX: Record<string, string> = {
  mtn_momo: '+2376700',
  orange_money: '+2376990',
  wave: '+2217700',
  mpesa: '+2547000',
  airtel_money: '+2567500',
  moov_money: '+2290100',
};
const CURRENCY: Record<string, string> = { mtn_momo: 'XAF', orange_money: 'XAF', wave: 'XOF', mpesa: 'KES', airtel_money: 'UGX', moov_money: 'XOF' };
/** Amount typed in the form, in major units, to the API's minor units (KES has 2 decimals). */
const MINOR: Record<string, number> = { KES: 100 };

const state = {
  txs: [] as Tx[],
  deliveries: [] as Delivery[],
  endpoints: [] as string[],
  selected: new URLSearchParams(location.search).get('tx'),
  scenario: '0000',
  operator: 'mtn_momo',
  kind: 'payments' as 'payments' | 'payouts',
  error: '',
  busy: false,
  /** The API object is open: the panel widens to show it beside the receipt. */
  api: false,
  /** On a phone, the sheet with the 14 endings is open. */
  endings: false,
};

function switchTheme() {
  toggleTheme();
  draw();
}
const isDark = () => currentTheme() === 'dark';

async function refresh() {
  try {
    const [p, o, h] = await Promise.all([
      api<{ data: Tx[] }>('/v1/payments?limit=100'),
      api<{ data: Tx[] }>('/v1/payouts?limit=100'),
      api<{ data: Delivery[]; endpoints: string[] }>('/v1/simulator/webhooks'),
    ]);
    state.txs = [...p.data, ...o.data].sort((a, b) => (a.id < b.id ? 1 : -1));
    state.deliveries = h.data;
    state.endpoints = h.endpoints;
  } catch (err) {
    state.error = (err as Error).message;
  }
  draw();
}

async function send(e: Event) {
  e.preventDefault();
  const form = new FormData(e.target as HTMLFormElement);
  state.busy = true;
  state.error = '';
  draw();
  try {
    const { kind } = state;
    const currency = CURRENCY[state.operator]!;
    const tx = await api<Tx>(`/v1/${kind}`, {
      method: 'POST',
      headers: { 'idempotency-key': crypto.randomUUID() },
      body: JSON.stringify({
        amount: Math.round(Number(form.get('amount')) * (MINOR[currency] ?? 1)),
        currency,
        operator: state.operator,
        phone: `${PREFIX[state.operator]}${state.scenario}`,
        reference: `TEST-${Math.floor(1000 + Math.random() * 9000)}`,
        description: 'Simulator test',
      }),
    });
    state.selected = tx.id;
  } catch (err) {
    state.error = (err as Error).message;
  }
  state.busy = false;
  await refresh();
}

async function resolve(id: string, verb: 'approve' | 'decline') {
  try {
    await api(`/v1/simulator/transactions/${id}/${verb}`, { method: 'POST' });
  } catch (err) {
    state.error = (err as Error).message;
  }
  await refresh();
}

const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

function figure() {
  // FCFA is one figure for people: Central (XAF) and West (XOF) African francs are at par.
  const todays = state.txs.filter((t) => t.object === 'payment' && isToday(t.created_at));
  const collected = todays.filter((t) => t.status === 'succeeded' && (t.currency === 'XAF' || t.currency === 'XOF')).reduce((a, t) => a + t.amount, 0);
  const waiting = state.txs.filter((t) => t.status === 'pending').length;
  const unconfirmed = state.txs.filter((t) => t.status === 'unconfirmed').length;
  const failed = todays.filter((t) => t.status === 'failed' || t.status === 'expired').length;
  return html`<section class="figure" aria-labelledby="collected">
    <pas-text id="collected" variant="caption" tone="muted">Collected today, in FCFA</pas-text>
    <pas-amount size="display-l" .value=${collected} currency="XAF" style="--chars: ${new Intl.NumberFormat('fr-FR').format(collected).length}"></pas-amount>
    <p class="line"><b>${todays.length}</b> payments today. <b>${waiting}</b> waiting for a customer, <b>${failed}</b> failed or expired.${unconfirmed ? html` <b>${unconfirmed}</b> unconfirmed: the operator has not said whether money moved.` : nothing}</p>
  </section>`;
}

const operatorName = (op: string) => OPERATORS[op]?.name ?? op;

/** A few options stay in view as tiles, never behind a menu. The line above names the chosen one when the tiles show only a logo. */
function pick(model: ChoiceUiModel, chosen: string, choose: (value: string) => void, icons: unknown, name = '') {
  return html`<div class="pick ${name}">
    <p class="pick-label" aria-hidden="true">${model.label}<span>${chosen}</span></p>
    <pas-choice .model=${model} @pas-choose=${(e: CustomEvent<{ value: string }>) => { choose(e.detail.value); draw(); }}>${icons}</pas-choice>
  </div>`;
}

/**
 * The 14 endings, each with its drawing, its digits and its name (pas-ending): one to a row, in a list that scrolls
 * inside the card. A phone has no room for fourteen: one line says the chosen ending and opens them all in a sheet
 * from below.
 * What the chosen one does sits right under them.
 */
function outcomes() {
  const ending = ENDINGS[state.scenario]!;
  const all = Object.keys(ENDINGS);
  const shut = () => { state.endings = false; draw(); };
  // In the sheet the arrow keys move the choice without closing it: a tap (a click with a count), or Enter, closes it.
  // A tap closes it after the choice is made, once the ring has moved to the row (the fast duration, 130ms).
  // Opened, the sheet puts the focus on the chosen ending (autofocus), not on its close button.
  const list = (inSheet = false) => html`<pas-choice
    class="endings"
    ?autofocus=${inSheet}
    .model=${{ kind: 'icons', label: 'How it ends', value: state.scenario, corner: 'start', options: all.map((n) => ({ value: n, label: endingLabel(n) })) }}
    @pas-choose=${(e: CustomEvent<{ value: string }>) => { state.scenario = e.detail.value; draw(); }}
    @click=${(e: MouseEvent) => { if (inSheet && e.detail > 0) setTimeout(shut, 130); }}
    @keydown=${(e: KeyboardEvent) => { if (inSheet && e.key === 'Enter') { e.preventDefault(); shut(); } }}
  >${all.map((n) => html`<pas-ending slot=${n} suffix=${n} named></pas-ending>`)}</pas-choice>`;
  return html`<div class="pick outcomes">
      <p class="pick-label" aria-hidden="true">How it ends<span>the last 4 digits of the number</span></p>
      ${list()}
      <button type="button" class="ending-now" aria-haspopup="dialog" aria-label=${`How it ends: ${endingLabel(state.scenario)} Choose one of the ${all.length}.`} @click=${() => { state.endings = true; draw(); }}>
        <pas-ending suffix=${state.scenario} named></pas-ending><pas-icon name="chevron-down"></pas-icon>
      </button>
      <pas-sheet side="bottom" label="How it ends" ?open=${state.endings} @pas-close=${shut}>${list(true)}</pas-sheet>
    </div>
    <div class="ending-note" data-tone=${ending.tone}><span>${ending.text}</span><code>${ending.event}</code></div>`;
}

/** The test number, its last 4 digits apart: they are the ending chosen just above. Every prefix starts with a 3-digit country code. */
const number = () => {
  const p = PREFIX[state.operator]!;
  return `${p.slice(0, 4)} ${p.slice(4)} ${state.scenario}`;
};

const amountUnit = () => {
  const c = CURRENCY[state.operator]!;
  return c === 'XAF' || c === 'XOF' ? 'FCFA' : c;
};

/** The workbench: everything a test needs, in one card whose Send button stays on screen while it scrolls. */
function sendForm() {
  return html`<section class="bench" aria-labelledby="send-title">
    <pas-text id="send-title" variant="title" as="h2">Test a payment</pas-text>
    <form class="send" @submit=${send}>
      ${pick(
        { kind: 'icons', label: 'Operator', value: state.operator, corner: 'start', options: Object.keys(PREFIX).map((op) => ({ value: op, label: operatorName(op) })) },
        operatorName(state.operator),
        (value) => { state.operator = value; },
        Object.keys(PREFIX).map((op) => html`<pas-operator slot=${op} operator=${op} compact></pas-operator>`),
        'operators',
      )}
      ${pick(
        { kind: 'named', label: 'Type', value: state.kind, corner: 'start', options: [{ value: 'payments', label: 'Payment' }, { value: 'payouts', label: 'Payout' }] },
        '',
        (value) => { state.kind = value === 'payouts' ? 'payouts' : 'payments'; },
        html`<pas-icon slot="payments" name="arrow-down-left"></pas-icon><pas-icon slot="payouts" name="arrow-up-right"></pas-icon>`,
      )}
      <pas-field label="Amount" trailing=${amountUnit()}>
        <input name="amount" type="text" inputmode="numeric" pattern="[0-9]+" autocomplete="off" value="5000" required />
      </pas-field>
      ${outcomes()}
      <pas-button type="submit" full ?loading=${state.busy}>Send to <span class="number">${number()}</span></pas-button>
    </form>
    <p class="error" role="alert">${state.error}</p>
  </section>`;
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Each delivery as your server got it: the event and its attempt, the answer, the time. Columns line up row to row. */
function hooks() {
  return html`<section aria-labelledby="hooks-title">
    <div class="section-head"><pas-text id="hooks-title" variant="title" as="h2">Webhooks</pas-text>${state.endpoints.length ? html`<pas-text variant="caption" tone="muted">to <code>${state.endpoints.join(', ')}</code></pas-text>` : nothing}</div>
    ${!state.endpoints.length
      ? html`<p class="empty">No endpoint. Restart with <code>--forward-to http://localhost:3000/webhooks</code> to receive signed events.</p>`
      : state.deliveries.length
        ? html`<ul class="hooks">
            ${state.deliveries.slice(0, 8).map(
              (d) => html`<li>
                <span class="what"><code>${d.event_type}</code><span>attempt ${d.attempt}${d.error ? ` · ${d.error}` : ''}</span></span>
                <span class="answer" data-tone=${d.status && d.status < 300 ? 'success' : 'danger'}>${d.status ?? 'no answer'}</span>
                <time datetime=${d.at}>${clock(d.at)}</time>
              </li>`,
            )}
          </ul>`
        : html`<p class="empty">Nothing yet. Each final status is signed and sent here.</p>`}
  </section>`;
}

function detail() {
  const tx = state.txs.find((t) => t.id === state.selected);
  const close = () => {
    state.selected = null;
    state.api = false;
    draw();
  };
  const toggle = () => {
    state.api = !state.api;
    draw();
    // On a phone the object opens under the receipt, out of sight: the panel follows it down.
    if (state.api && matchMedia('(max-width: 767px)').matches) {
      const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      setTimeout(() => document.getElementById('api-object')?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' }), 89);
    }
  };
  // The receipt keeps its width; the API object takes the room the panel makes when it widens.
  return html`<pas-sheet side="right" label=${tx?.object === 'payout' ? 'Payout' : 'Payment'} ?open=${!!tx} ?wide=${state.api} @pas-close=${close}>
    ${tx
      ? html`<div class="detail ${state.api ? 'wide' : ''}">
          <div class="receipt">
          <pas-checkout flat .transaction=${tx}>
            ${tx.status === 'pending' || tx.status === 'unconfirmed'
              ? html`<div slot="actions" class="actions">
                  <pas-button @click=${() => resolve(tx.id, 'approve')}>Approve</pas-button>
                  <pas-button variant="secondary" @click=${() => resolve(tx.id, 'decline')}>Decline</pas-button>
                </div>`
              : nothing}
            <span slot="note">${tx.status === 'pending' ? 'What your customer reads. Approve or decline as if you were their phone.' : (tx.failure_message ?? '')}</span>
          </pas-checkout>
          ${tx.next_action ? html`<pas-button variant="secondary" href=${tx.next_action.url} target="_blank">Open the customer page <pas-icon slot="end" name="arrow-up-right"></pas-icon></pas-button>` : nothing}
          <pas-button variant="ghost" size="sm" @click=${toggle}><pas-icon slot="start" name="code"></pas-icon>${state.api ? 'Hide the API object' : 'Show the API object'}</pas-button>
          </div>
          <div class="api" id="api-object" ?inert=${!state.api}><pre>${JSON.stringify(tx, null, 2).split('\n').map((l) => html`<span class="ln" style="--depth: ${l.length - l.trimStart().length}">${l.trimStart()}</span>`)}</pre></div>
        </div>`
      : nothing}
  </pas-sheet>`;
}

function dashboard() {
  return html`<header class="bar">
      <pas-logo></pas-logo>
      <span class="mode">Simulator · no real money</span>
      <span class="spacer"></span>
      <pas-button variant="ghost" size="sm" label=${isDark() ? 'Light theme' : 'Dark theme'} @click=${switchTheme}><pas-icon name=${isDark() ? 'sun' : 'moon'}></pas-icon></pas-button>
    </header>
    <main class="desk">
      <div class="major">
        ${figure()}
        <section aria-labelledby="tx-title">
          <div class="section-head"><pas-text id="tx-title" variant="title" as="h2">Transactions</pas-text><pas-text variant="caption" tone="muted">${state.txs.length} in this session</pas-text></div>
          <pas-transaction-list .transactions=${state.txs} .selected=${state.selected ?? undefined} empty="Nothing yet. Send a test transaction, or call POST /v1/payments." @pas-select=${(e: CustomEvent<{ id: string }>) => { state.selected = e.detail.id; draw(); }}></pas-transaction-list>
        </section>
        ${hooks()}
      </div>
      <aside class="minor">${sendForm()}</aside>
    </main>
    ${detail()}`;
}

const root = document.getElementById('app')!;
/** The list of endings fits the screen (fitRows): measured on load and when the window changes. */
function fitEndings() {
  const list = document.querySelector<HTMLElement>('.pick.outcomes > pas-choice.endings');
  const card = document.querySelector('.bench');
  if (list && card) fitRows(list, card);
}
addEventListener('resize', fitEndings);

let fitted = false;
function draw() {
  render(dashboard(), root);
  if (!fitted) { fitted = true; requestAnimationFrame(fitEndings); }
}

// The top bar turns to glass only once content scrolls under it.
addEventListener('scroll', () => document.body.classList.toggle('scrolled', scrollY > 0), { passive: true });

poll(refresh);
