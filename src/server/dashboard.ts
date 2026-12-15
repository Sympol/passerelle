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
  :root { --bg:#F6F5F1; --card:#fff; --line:#ECEAF2; --ink:#14161B; --muted:#7A7E8A; --ok:#1E9E63; --okbg:#E3F5EA; --ko:#C2410C; --kobg:#FFEDE0; --wait:#9A6700; --waitbg:#FFF6D6; --lilac:#E4DFFF; --mint:#D6F3E4; --peach:#FFE8D6; --sky:#E1F4FF; }
  * { box-sizing:border-box; }
  body { margin:0; font:14px/1.5 Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background:var(--bg); color:var(--ink); }
  header { max-width:1180px; margin:0 auto; padding:28px 24px 8px; display:flex; gap:14px; align-items:center; flex-wrap:wrap; }
  .logo { width:40px; height:40px; border-radius:12px; background:var(--ink); display:grid; place-items:center; }
  h1 { margin:0; font-size:20px; font-weight:700; }
  .badge { background:var(--lilac); color:#4B3FC0; font-size:12px; font-weight:600; padding:4px 10px; border-radius:999px; }
  header p { margin:0 0 0 auto; color:var(--muted); }
  main { max-width:1180px; margin:0 auto; padding:16px 24px 40px; display:grid; gap:20px; grid-template-columns: 1fr 1fr; }
  section { background:var(--card); border-radius:24px; padding:22px 24px; box-shadow:0 10px 30px rgba(43,37,64,.06); }
  .full { grid-column:1 / -1; }
  h2 { margin:0 0 14px; font-size:15px; font-weight:700; }
  .stats { display:grid; grid-template-columns:repeat(4, 1fr); gap:14px; grid-column:1 / -1; }
  .stat { border-radius:22px; padding:18px 20px; }
  .stat small { color:#5B5F6B; font-weight:500; } .stat b { display:block; font-size:26px; letter-spacing:-.5px; margin-top:4px; }
  .stat.dark { background:var(--ink); color:#fff; } .stat.dark small { color:#A7ABB8; } .stat.dark b span { color:#FFD66B; font-size:14px; margin-left:4px; }
  form { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
  label { display:grid; gap:6px; color:var(--muted); font-size:12px; font-weight:500; }
  label.wide { grid-column:1 / -1; }
  input, select { min-width:0; width:100%; font:inherit; padding:11px 14px; border-radius:14px; border:1px solid var(--line); background:#FAFAFC; color:var(--ink); }
  button { font:inherit; cursor:pointer; border:0; border-radius:999px; font-weight:600; }
  form button { grid-column:1 / -1; background:var(--ink); color:#fff; padding:13px; }
  .scen { display:grid; gap:8px; }
  .scen div { display:flex; gap:10px; align-items:center; font-size:13px; }
  .scen code { white-space:nowrap; background:#F3F2F8; border-radius:8px; padding:2px 8px; font-weight:600; color:var(--ink); }
  .scen span { color:var(--muted); }
  table { width:100%; border-collapse:separate; border-spacing:0 6px; font-variant-numeric:tabular-nums; }
  th { text-align:left; color:var(--muted); font-weight:500; font-size:12px; padding:0 10px; }
  td { padding:12px 10px; background:#FAFAFC; } td:first-child { border-radius:14px 0 0 14px; } td:last-child { border-radius:0 14px 14px 0; text-align:right; }
  code { font-size:12px; color:var(--muted); }
  .op { display:inline-flex; align-items:center; gap:8px; font-weight:600; }
  .dot { width:26px; height:26px; border-radius:50%; display:inline-grid; place-items:center; font-size:9px; font-weight:800; }
  .pill { padding:4px 10px; border-radius:999px; font-size:12px; font-weight:600; }
  .succeeded { background:var(--okbg); color:var(--ok); } .failed, .expired { background:var(--kobg); color:var(--ko); } .pending { background:var(--waitbg); color:var(--wait); }
  .ghost { background:#fff; color:var(--ink); border:1px solid var(--line); padding:6px 12px; font-size:12px; text-decoration:none; border-radius:999px; font-weight:600; }
  .empty { color:var(--muted); text-align:center !important; border-radius:14px !important; }
  #error { color:var(--ko); min-height:1em; margin-top:8px; }
  @media (max-width: 860px) { main { grid-template-columns:1fr; } .stats { grid-template-columns:1fr 1fr; } }
</style>
</head>
<body>
<header>
  <div class="logo"><svg width="26" height="26" viewBox="0 0 52 52"><path d="M9 36 C 15 16, 37 16, 43 36" fill="none" stroke="#FFD66B" stroke-width="6" stroke-linecap="round"/><circle cx="9" cy="37" r="4" fill="#C9F0DC"/><circle cx="43" cy="37" r="4" fill="#D9D3FF"/></svg></div>
  <h1>Passerelle</h1><span class="badge">Simulator</span>
  <p>Test mobile money offline. Nothing here is real money.</p>
</header>
<main>
  <div class="stats">
    <div class="stat dark"><small>Collected</small><b id="s-total">0<span>FCFA</span></b></div>
    <div class="stat" style="background:var(--mint)"><small>Success rate</small><b id="s-rate">–</b></div>
    <div class="stat" style="background:var(--waitbg)"><small>Pending</small><b id="s-pending">0</b></div>
    <div class="stat" style="background:var(--lilac)"><small>Webhooks delivered</small><b id="s-hooks">0</b></div>
  </div>
  <section>
    <h2>New test transaction</h2>
    <form id="f">
      <label>Type<select name="kind"><option value="payments">Payment (collect)</option><option value="payouts">Payout (send)</option></select></label>
      <label>Operator<select name="operator"><option value="mtn_momo">MTN MoMo</option><option value="orange_money">Orange Money</option><option value="wave">Wave</option><option value="mpesa">M-Pesa</option><option value="airtel_money">Airtel Money</option><option value="moov_money">Moov Money</option></select></label>
      <label>Amount<input name="amount" type="number" min="1" value="5000"></label>
      <label>Currency<input name="currency" value="XAF" maxlength="3"></label>
      <label class="wide">Scenario<select name="scenario">${options}</select></label>
      <button>Send test transaction</button>
    </form>
    <div id="error"></div>
  </section>
  <section>
    <h2>Test numbers</h2>
    <div class="scen">${SCENARIOS.map((sc) => `<div><code>…${sc.suffix}</code><b>${sc.name}</b><span>${sc.description}</span></div>`).join('')}</div>
  </section>
  <section class="full"><h2>Transactions</h2><table><thead><tr><th>Operator</th><th>Id</th><th>Amount</th><th>Phone</th><th>Status</th><th></th></tr></thead><tbody id="txs"></tbody></table></section>
  <section class="full"><h2>Webhook deliveries <code id="endpoints"></code></h2><table><thead><tr><th>Time</th><th>Event</th><th>Attempt</th><th>Result</th></tr></thead><tbody id="hooks"></tbody></table></section>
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
  const OPS = { mtn_momo:['MTN','#FFCC00','#14161B','MTN MoMo'], orange_money:['OM','#FF7900','#fff','Orange Money'], wave:['W','#1DC8FF','#14161B','Wave'], mpesa:['M','#4CAF50','#fff','M-Pesa'], airtel_money:['A','#E40000','#fff','Airtel'], moov_money:['MV','#0066B3','#fff','Moov'] };
  const op = o => { const x = OPS[o] || ['?','#ddd','#111',o]; return '<span class="op"><span class="dot" style="background:' + x[1] + ';color:' + x[2] + '">' + x[0] + '</span>' + x[3] + '</span>'; };
  document.getElementById('txs').innerHTML = txs.length ? txs.map(t => '<tr><td>' + op(t.operator) + '</td><td><code>' + esc(t.reference || t.id) + '</code><br><code>' + t.object + '</code></td><td><b>' + fmt(t.amount, esc(t.currency)) + '</b></td><td>' + esc(t.phone) + '</td><td><span class="pill ' + t.status + '">' + t.status + '</span>' + (t.failure_code ? ' <code>' + esc(t.failure_code) + '</code>' : '') + '</td><td>' + (t.status === 'pending' ? (t.next_action ? '<a class="ghost" target="_blank" href="' + esc(t.next_action.url) + '">Checkout ↗</a> ' : '') + '<button class="ghost" onclick="resolve(\\'' + t.id + '\\',\\'approve\\')">Approve</button> <button class="ghost" onclick="resolve(\\'' + t.id + '\\',\\'decline\\')">Decline</button>' : '') + '</td></tr>').join('') : '<tr><td colspan="6" class="empty">No transaction yet. Send one, or call the API.</td></tr>';
  const pays = p.data.filter(t => t.currency === 'XAF' && t.status === 'succeeded').reduce((a, t) => a + t.amount, 0);
  const done = txs.filter(t => t.status !== 'pending');
  document.getElementById('s-total').innerHTML = new Intl.NumberFormat('fr-FR').format(pays) + '<span>FCFA</span>';
  document.getElementById('s-rate').textContent = done.length ? Math.round(100 * done.filter(t => t.status === 'succeeded').length / done.length) + ' %' : '–';
  document.getElementById('s-pending').textContent = txs.filter(t => t.status === 'pending').length;
  document.getElementById('s-hooks').textContent = h.data.filter(d => d.status && d.status < 300).length;
  document.getElementById('endpoints').textContent = h.endpoints.length ? '→ ' + h.endpoints.join(', ') : '(no endpoint: start with --forward-to <url>)';
  document.getElementById('hooks').innerHTML = h.data.length ? h.data.slice(0, 30).map(d => '<tr><td>' + new Date(d.at).toLocaleTimeString() + '</td><td>' + esc(d.event_type) + ' <code>' + esc(d.event_id) + '</code></td><td>#' + d.attempt + '</td><td>' + (d.status && d.status < 300 ? '<span class="pill succeeded">' + d.status + '</span>' : '<span class="pill failed">' + esc(d.status || d.error) + '</span>') + '</td></tr>').join('') : '<tr><td colspan="4" class="empty">No delivery yet.</td></tr>';
}
refresh(); setInterval(refresh, 1500);
</script>
</body>
</html>`;
}

const BRAND: Record<string, { name: string; color: string; soft: string; short: string; ink: string }> = {
  wave: { name: 'Wave', color: '#1DC8FF', soft: '#E1F4FF', short: 'W', ink: '#14161B' },
  orange_money: { name: 'Orange Money', color: '#FF7900', soft: '#FFEDE0', short: 'OM', ink: '#fff' },
  mtn_momo: { name: 'MTN MoMo', color: '#FFCC00', soft: '#FFF6D6', short: 'MTN', ink: '#14161B' },
  mpesa: { name: 'M-Pesa', color: '#4CAF50', soft: '#E3F5EA', short: 'M', ink: '#fff' },
  airtel_money: { name: 'Airtel Money', color: '#E40000', soft: '#FDE4E4', short: 'A', ink: '#fff' },
  moov_money: { name: 'Moov Money', color: '#0066B3', soft: '#E0ECF8', short: 'MV', ink: '#fff' },
};

/** Fake operator checkout page for redirect based operators (simulator only). */
export function checkoutHtml(apiKey: string, tx: Transaction): string {
  const brand = BRAND[tx.operator] ?? { name: tx.operator, color: '#FFD66B', soft: '#FFF6D6', short: '?', ink: '#14161B' };
  const esc = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const amount = new Intl.NumberFormat('fr-FR').format(tx.amount);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(brand.name)} · simulated checkout</title>
<style>
  body { margin:0; min-height:100vh; display:grid; place-items:center; background:linear-gradient(160deg, #F7F5F0, #EFEDF7); font:15px/1.5 Inter, system-ui, sans-serif; color:#14161B; }
  .phone { width:340px; background:#fff; border-radius:36px; padding:22px; box-shadow:0 24px 60px rgba(43,37,64,.14); display:grid; gap:14px; }
  .brand { display:flex; align-items:center; gap:10px; font-weight:700; }
  .dot { width:34px; height:34px; border-radius:50%; display:grid; place-items:center; font-size:11px; font-weight:800; background:${brand.color}; color:${brand.ink}; }
  .tag { margin-left:auto; font-size:11px; font-weight:600; background:#E4DFFF; color:#4B3FC0; padding:4px 10px; border-radius:999px; }
  .amount { background:${brand.soft}; border-radius:24px; padding:22px; text-align:center; }
  .amount small { color:#5B5F6B; } .amount h1 { margin:4px 0 0; font-size:34px; letter-spacing:-1px; } .amount h1 span { font-size:16px; color:#5B5F6B; margin-left:4px; }
  .row { display:flex; justify-content:space-between; font-size:13px; color:#7A7E8A; padding:0 4px; } .row b { color:#14161B; }
  input { font:inherit; padding:14px; border:1px solid #ECEAF2; background:#FAFAFC; border-radius:16px; text-align:center; letter-spacing:10px; font-size:18px; }
  button { font:inherit; font-weight:600; padding:14px; border-radius:999px; border:0; cursor:pointer; }
  .ok { background:#14161B; color:#fff; } .ko { background:#F3F2F8; color:#14161B; }
  .note { text-align:center; font-size:12px; color:#A0A4AF; }
  #result { text-align:center; font-weight:700; min-height:1.5em; }
</style></head>
<body><div class="phone">
  <div class="brand"><span class="dot">${esc(brand.short)}</span>${esc(brand.name)}<span class="tag">Simulator</span></div>
  <div class="amount"><small>Amount to pay</small><h1>${amount}<span>${esc(tx.currency)}</span></h1></div>
  <div class="row"><span>Payer</span><b>${esc(tx.phone)}</b></div>
  <div class="row"><span>Reference</span><b>${esc(tx.reference ?? tx.id)}</b></div>
  ${tx.status === 'pending' ? `<input id="pin" type="password" inputmode="numeric" maxlength="4" placeholder="PIN" aria-label="PIN (any 4 digits)">
  <button class="ok" onclick="go('approve')">Confirm payment</button>
  <button class="ko" onclick="go('decline')">Cancel</button>` : ''}
  <div id="result">${tx.status === 'pending' ? '' : esc(tx.status)}</div>
  <div class="note">Simulated page. No real money moves.</div>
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
