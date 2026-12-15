import '@nativia/passerelle-ui/define';
import type { CheckoutTransaction, PasCheckout } from '@nativia/passerelle-ui';

// Theme: the inline head script applies a saved choice before paint; this only switches it.
for (const b of document.querySelectorAll<HTMLElement>('[data-toggle-theme]')) {
  b.addEventListener('click', () => {
    const root = document.documentElement;
    const dark = (root.dataset.theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
    root.dataset.theme = dark ? 'light' : 'dark';
    localStorage.setItem('pas-theme', root.dataset.theme);
  });
}

// The top bar turns to glass only once content scrolls under it.
const onScroll = () => document.body.classList.toggle('scrolled', scrollY > 0);
addEventListener('scroll', onScroll, { passive: true });
onScroll();

const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
if (motion) document.documentElement.classList.add('motion');

// Reveals: each block plays once, when it first enters the viewport.
const reveal = (el: Element, threshold = 0.3) => {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('in');
        io.unobserve(e.target);
      }
    },
    { threshold },
  );
  io.observe(el);
};
for (const h of document.querySelectorAll<HTMLElement>('[data-split]')) {
  const words = (h.textContent ?? '').trim().split(/\s+/);
  h.setAttribute('aria-label', words.join(' '));
  h.replaceChildren(
    ...words.flatMap((w, i) => {
      const span = document.createElement('span');
      span.className = 'w';
      span.setAttribute('aria-hidden', 'true');
      span.style.setProperty('--i', String(i));
      span.textContent = w;
      return i ? [document.createTextNode(' '), span] : [span];
    }),
  );
  requestAnimationFrame(() => requestAnimationFrame(() => h.classList.add('in')));
}
for (const el of document.querySelectorAll('.hero')) requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
for (const li of document.querySelectorAll('[data-steps] li')) reveal(li, 0.8);
for (const el of document.querySelectorAll('[data-reveal-code], [data-closing]')) reveal(el);
for (const table of document.querySelectorAll<HTMLElement>('[data-reveal-rows]')) {
  for (const [i, tr] of [...table.querySelectorAll<HTMLElement>('tbody tr')].entries()) tr.style.setProperty('--i', String(i));
  reveal(table, 0.2);
}

// The demo stage: the real checkout component, the customer's phone and your server's log.
// On mobile money the customer always confirms on the phone, never on the page. The stage
// plays by itself while on screen, until the visitor takes the phone; then it waits for them.
for (const stage of document.querySelectorAll<HTMLElement>('[data-scene]')) {
  const checkout = stage.querySelector<PasCheckout>('pas-checkout[data-demo]');
  if (!checkout) continue;
  const done = stage.querySelector<HTMLElement>('[data-done]');
  const log = stage.querySelector<HTMLElement>('[data-log]');
  const fresh = (): CheckoutTransaction => ({
    id: 'pay_demo',
    operator: checkout.dataset.operator ?? 'mtn_momo',
    amount: Number(checkout.dataset.amount ?? 15000),
    currency: checkout.dataset.currency ?? 'XAF',
    phone: checkout.dataset.phone ?? '+237670000000',
    reference: checkout.dataset.reference ?? 'CMD-1042',
    status: 'pending',
    expires_at: new Date(Date.now() + 4 * 60_000).toISOString(),
  });
  let timers: ReturnType<typeof setTimeout>[] = [];
  let visible = false;
  let touched = false;
  const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));
  const line = (html: string) => {
    if (!log) return;
    const li = document.createElement('li');
    const now = new Date();
    li.innerHTML = `<time>${now.toTimeString().slice(0, 8)}</time>${html}`;
    log.append(li);
  };

  const start = () => {
    for (const t of timers) clearTimeout(t);
    timers = [];
    checkout.transaction = fresh();
    stage.dataset.phase = 'idle';
    stage.dataset.step = '1';
    log?.replaceChildren();
    line('<span>POST /v1/payments <span class="ok">201</span></span><span class="sub">pay_demo · 15000 XAF · pending</span>');
    later(motion ? 700 : 0, () => line('<span>→ MTN MoMo</span><span class="sub">request sent to +237 6••••••00</span>'));
    later(motion ? 1300 : 0, () => {
      stage.dataset.phase = 'ring';
      stage.dataset.step = '2';
      // Nobody has touched the phone yet: show what happens by confirming for them.
      if (!touched && motion) later(3400, () => settle('succeeded', true));
    });
  };
  const settle = (outcome: 'succeeded' | 'failed', auto = false) => {
    if (stage.dataset.phase !== 'ring' || !checkout.transaction) return;
    if (auto) {
      const ok = stage.querySelector<HTMLElement>('.notif-actions .ok');
      ok?.classList.add('pressed');
      later(160, () => ok?.classList.remove('pressed'));
    }
    later(auto ? 200 : 0, () => {
      if (!checkout.transaction) return;
      const paid = outcome === 'succeeded';
      checkout.transaction = { ...checkout.transaction, status: outcome };
      stage.dataset.phase = 'done';
      if (done) done.textContent = paid ? 'Paiement confirmé' : 'Paiement refusé';
      line(`<span>← MTN MoMo <span class="${paid ? 'ok' : 'ko'}">${paid ? 'SUCCESSFUL' : 'REJECTED'}</span></span>`);
      later(600, () => {
        line(`<span>POST /webhooks <span class="ok">200</span></span><span class="sub"><span class="ev">payment.${outcome}</span> · signed HMAC-SHA256</span>`);
        stage.dataset.step = '3';
      });
      later(5200, () => (visible || touched) && start());
    });
  };
  for (const b of stage.querySelectorAll<HTMLElement>('[data-outcome]')) {
    b.addEventListener('click', () => {
      touched = true;
      settle(b.dataset.outcome as 'succeeded' | 'failed');
    });
  }
  new IntersectionObserver(
    ([e]) => {
      const was = visible;
      visible = e.isIntersecting;
      if (visible) stage.classList.add('in');
      if (visible && !was && stage.dataset.phase !== 'ring') start();
    },
    { threshold: 0.3 },
  ).observe(stage);
  checkout.transaction = fresh();
}

// Copy buttons on code blocks.
for (const b of document.querySelectorAll<HTMLElement>('[data-copy]')) {
  b.addEventListener('click', async () => {
    const target = document.getElementById(b.dataset.copy!);
    if (!target) return;
    await navigator.clipboard.writeText(target.textContent ?? '');
    b.textContent = 'Copied';
    setTimeout(() => (b.textContent = 'Copy'), 1500);
  });
}
