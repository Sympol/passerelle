import type { Transaction } from '../core/types.js';
import { SCENARIOS } from '../simulator/scenarios.js';

/** Local dashboard served by `passerelle dev`. Development only: it embeds the test API key. */
export function dashboardHtml(apiKey: string): string {
  const options = SCENARIOS.map(
    (s) => `<option value="${s.suffix}">${s.suffix} · ${s.name}: ${s.description}</option>`,
  ).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Passerelle · simulator</title>
<style>
  :root { --bg:#0f1115; --card:#181b22; --line:#2a2f3a; --text:#e8eaf0; --muted:#9aa3b2; --ok:#3ecf8e; --ko:#f06464; --wait:#f5b942; --accent:#ffcc00; }
  * { box-sizing: border-box; }
  body { margin:0; font:14px/1.5 system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background:var(--bg); color:var(--text); }
  header { padding:20px 24px; border-bottom:1px solid var(--line); display:flex; gap:12px; align-items:baseline; flex-wrap:wrap; }
  h1 { margin:0; font-size:20px; } h1 span { color:var(--accent); }
  header p { margin:0; color:var(--muted); }
  main { padding:24px; display:grid; gap:24px; max-width:1200px; }
  section { background:var(--card); border:1px solid var(--line); border-radius:10px; padding:16px 20px; }
  h2 { margin:0 0 12px; font-size:15px; }
  form { display:grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap:10px; align-items:end; }
  label { display:grid; gap:4px; color:var(--muted); font-size:12px; }
  input, select, button { font:inherit; padding:8px 10px; border-radius:6px; border:1px solid var(--line); background:#11141a; color:var(--text); }
  label.wide { grid-column: 1 / -1; }
  button { cursor:pointer; background:var(--accent); color:#111; border:0; font-weight:600; }
  a.ghost { color:var(--text); text-decoration:none; border:1px solid var(--line); border-radius:6px; padding:4px 8px; }
  button.ghost { background:transparent; color:var(--text); border:1px solid var(--line); padding:4px 8px; font-weight:500; }
  table { width:100%; border-collapse:collapse; font-variant-numeric: tabular-nums; }
  th, td { text-align:left; padding:8px 6px; border-bottom:1px solid var(--line); vertical-align:top; }
  th { color:var(--muted); font-weight:500; font-size:12px; }
  code { font-size:12px; color:var(--muted); }
  .pill { padding:2px 8px; border-radius:999px; font-size:12px; font-weight:600; }
  .succeeded { background:rgba(62,207,142,.15); color:var(--ok); }
  .failed, .expired { background:rgba(240,100,100,.15); color:var(--ko); }
  .pending { background:rgba(245,185,66,.15); color:var(--wait); }
  .empty { color:var(--muted); padding:8px 0; }
  #error { color:var(--ko); min-height:1em; margin-top:8px; }
</style>
</head>
<body>
<header>
  <h1>Passerelle <span>simulator</span></h1>
  <p>Test mobile money offline. Nothing here is real money.</p>
</header>
<main>
  <section>
    <h2>New test transaction</h2>
    <form id="f">
      <label>Type<select name="kind"><option value="payments">Payment (collect)</option><option value="payouts">Payout (send)</option></select></label>
      <label>Operator<select name="operator"><option value="mtn_momo">MTN MoMo</option><option value="orange_money">Orange Money</option><option value="wave">Wave</option><option value="mpesa">M-Pesa</option><option value="airtel_money">Airtel Money</option><option value="moov_money">Moov Money</option></select></label>
      <label>Amount<input name="amount" type="number" min="1" value="500"></label>
      <label>Currency<input name="currency" value="XAF" maxlength="3"></label>
      <label class="wide">Scenario (last four digits of the number)<select name="scenario">${options}</select></label>
      <button>Send</button>
    </form>
    <div id="error"></div>
  </section>
  <section><h2>Transactions</h2><table><thead><tr><th>Id</th><th>Type</th><th>Amount</th><th>Operator</th><th>Phone</th><th>Status</th><th></th></tr></thead><tbody id="txs"></tbody></table></section>
  <section><h2>Webhook deliveries <code id="endpoints"></code></h2><table><thead><tr><th>Time</th><th>Event</th><th>Attempt</th><th>Result</th></tr></thead><tbody id="hooks"></tbody></table></section>
</main>
<script>
const KEY = ${JSON.stringify(apiKey)};
const api = (path, opts = {}) => fetch(path, { ...opts, headers: { authorization: 'Bearer ' + KEY, 'content-type': 'application/json', ...(opts.headers || {}) } }).then(async r => { const b = await r.json(); if (!r.ok) throw new Error(b.error ? b.error.message : r.status); return b; });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const fmt = (a, c) => new Intl.NumberFormat('fr-FR').format(a) + ' ' + c;
document.getElementById('f').addEventListener('submit', async e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  const prefix = { mtn_momo:'+2376700', orange_money:'+2376990', wave:'+2217700', mpesa:'+2547000', airtel_money:'+2567500', moov_money:'+2290100' }[d.operator];
  document.getElementById('error').textContent = '';
  try {
    await api('/v1/' + d.kind, { method:'POST', headers: { 'idempotency-key': crypto.randomUUID() }, body: JSON.stringify({ amount: Number(d.amount), currency: d.currency.toUpperCase(), operator: d.operator, phone: prefix + d.scenario, description: 'Dashboard test' }) });
    refresh();
  } catch (err) { document.getElementById('error').textContent = err.message; }
});
async function resolve(id, verb) { try { await api('/v1/simulator/transactions/' + id + '/' + verb, { method:'POST' }); refresh(); } catch (err) { alert(err.message); } }
async function refresh() {
  const [p, o, h] = await Promise.all([api('/v1/payments?limit=50'), api('/v1/payouts?limit=50'), api('/v1/simulator/webhooks')]);
  const txs = [...p.data, ...o.data].sort((a, b) => a.id < b.id ? 1 : -1).slice(0, 50);
  document.getElementById('txs').innerHTML = txs.length ? txs.map(t => '<tr><td><code>' + esc(t.id) + '</code></td><td>' + t.object + '</td><td>' + fmt(t.amount, esc(t.currency)) + '</td><td>' + esc(t.operator) + '</td><td>' + esc(t.phone) + '</td><td><span class="pill ' + t.status + '">' + t.status + '</span>' + (t.failure_code ? ' <code>' + esc(t.failure_code) + '</code>' : '') + '</td><td>' + (t.status === 'pending' ? (t.next_action ? '<a class="ghost" target="_blank" href="' + esc(t.next_action.url) + '">Checkout ↗</a> ' : '') + '<button class="ghost" onclick="resolve(\\'' + t.id + '\\',\\'approve\\')">Approve</button> <button class="ghost" onclick="resolve(\\'' + t.id + '\\',\\'decline\\')">Decline</button>' : '') + '</td></tr>').join('') : '<tr><td colspan="7" class="empty">No transaction yet. Send one above, or call the API.</td></tr>';
  document.getElementById('endpoints').textContent = h.endpoints.length ? '→ ' + h.endpoints.join(', ') : '(no endpoint: start with --forward-to <url>)';
  document.getElementById('hooks').innerHTML = h.data.length ? h.data.slice(0, 30).map(d => '<tr><td>' + new Date(d.at).toLocaleTimeString() + '</td><td>' + esc(d.event_type) + ' <code>' + esc(d.event_id) + '</code></td><td>#' + d.attempt + '</td><td>' + (d.status && d.status < 300 ? '<span class="pill succeeded">' + d.status + '</span>' : '<span class="pill failed">' + esc(d.status || d.error) + '</span>') + '</td></tr>').join('') : '<tr><td colspan="4" class="empty">No delivery yet.</td></tr>';
}
refresh(); setInterval(refresh, 1500);
</script>
</body>
</html>`;
}

const BRAND: Record<string, { name: string; color: string }> = {
  wave: { name: 'Wave', color: '#1dc8ff' },
  orange_money: { name: 'Orange Money', color: '#ff7900' },
  mtn_momo: { name: 'MTN MoMo', color: '#ffcc00' },
  mpesa: { name: 'M-Pesa', color: '#4caf50' },
  airtel_money: { name: 'Airtel Money', color: '#e40000' },
  moov_money: { name: 'Moov Money', color: '#0066b3' },
};

/** Fake operator checkout page for redirect based operators (simulator only). */
export function checkoutHtml(apiKey: string, tx: Transaction): string {
  const brand = BRAND[tx.operator] ?? { name: tx.operator, color: '#ffcc00' };
  const esc = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const amount = new Intl.NumberFormat('fr-FR').format(tx.amount);
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(brand.name)} · simulated checkout</title>
<style>
  body { margin:0; min-height:100vh; display:grid; place-items:center; background:#0f1115; font:15px/1.5 system-ui, sans-serif; color:#111; }
  .phone { width:340px; background:#fff; border-radius:28px; overflow:hidden; box-shadow:0 20px 60px rgba(0,0,0,.5); }
  .top { background:${brand.color}; padding:28px 24px; color:#111; }
  .top small { opacity:.7; } .top h1 { margin:4px 0 0; font-size:30px; }
  .body { padding:24px; display:grid; gap:12px; }
  .row { display:flex; justify-content:space-between; color:#555; font-size:13px; }
  input { font:inherit; padding:12px; border:1px solid #ddd; border-radius:10px; text-align:center; letter-spacing:8px; }
  button { font:inherit; font-weight:600; padding:12px; border-radius:10px; border:0; cursor:pointer; }
  .ok { background:#111; color:#fff; } .ko { background:#f2f2f2; color:#111; }
  .tag { text-align:center; font-size:12px; color:#999; }
  #result { text-align:center; font-weight:600; min-height:1.5em; }
</style></head>
<body><div class="phone">
  <div class="top"><small>${esc(brand.name)} · simulator</small><h1>${amount} ${esc(tx.currency)}</h1></div>
  <div class="body">
    <div class="row"><span>Payer</span><b>${esc(tx.phone)}</b></div>
    <div class="row"><span>Reference</span><b>${esc(tx.reference ?? tx.id)}</b></div>
    ${tx.status === 'pending' ? `<input id="pin" type="password" inputmode="numeric" maxlength="4" placeholder="PIN" aria-label="PIN (any 4 digits)">
    <button class="ok" onclick="go('approve')">Confirm payment</button>
    <button class="ko" onclick="go('decline')">Cancel</button>` : ''}
    <div id="result">${tx.status === 'pending' ? '' : esc(tx.status)}</div>
    <div class="tag">Simulated page. No real money moves.</div>
  </div>
</div>
<script>
async function go(verb) {
  const r = await fetch('/v1/simulator/transactions/${esc(tx.id)}/' + verb, { method: 'POST', headers: { authorization: 'Bearer ' + ${JSON.stringify(apiKey)} } });
  const b = await r.json();
  document.getElementById('result').textContent = r.ok ? (b.status === 'succeeded' ? '✓ Payment confirmed' : '✗ Payment cancelled') : b.error.message;
  document.querySelectorAll('button, input').forEach(e => e.remove());
}
</script></body></html>`;
}
