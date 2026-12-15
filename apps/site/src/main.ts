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
}
for (const el of document.querySelectorAll('[data-hero]')) requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
for (const list of document.querySelectorAll<HTMLElement>('[data-steps], [data-reveal-rows]')) {
  for (const [i, li] of [...list.children].entries()) (li as HTMLElement).style.setProperty('--i', String(i));
  reveal(list, 0.2);
}
for (const el of document.querySelectorAll('.head, [data-reveal-code], [data-closing]')) reveal(el);

// The photo settles into place as it scrolls up; its chips drift at their own pace.
for (const photo of document.querySelectorAll<HTMLElement>('[data-photo]')) {
  const chips = [...photo.querySelectorAll<HTMLElement>('.chip')];
  const speeds = [-0.12, -0.2, -0.06];
  let queued = false;
  const paint = () => {
    queued = false;
    const r = photo.getBoundingClientRect();
    const k = Math.min(1, Math.max(0, 1 - (r.top - innerHeight * 0.2) / (innerHeight * 0.6)));
    photo.style.setProperty('--k', k.toFixed(3));
    if (!motion) return;
    for (const [i, c] of chips.entries()) c.style.setProperty('--y', String(Math.round((r.top - innerHeight / 2) * speeds[i % speeds.length])));
  };
  addEventListener('scroll', () => {
    if (!queued) requestAnimationFrame(paint);
    queued = true;
  }, { passive: true });
  paint();
}

// The story: the payment plays as the page scrolls, one beat per quarter of the section,
// and rewinds when it scrolls back. The checkout is the real component. On mobile money the
// customer always confirms on the phone, never on the page: the phone's buttons work, and
// pick the ending.
for (const story of document.querySelectorAll<HTMLElement>('[data-story]')) {
  const flow = story.querySelector<HTMLElement>('[data-scene]');
  const checkout = story.querySelector<PasCheckout>('pas-checkout[data-demo]');
  if (!flow || !checkout) continue;
  const beats = [...story.querySelectorAll<HTMLElement>('[data-beat]')];
  const wires = [...story.querySelectorAll<HTMLElement>('[data-wire]')];
  const done = story.querySelector<HTMLElement>('[data-done]');
  const log = story.querySelector<HTMLElement>('[data-log]');
  const bar = story.querySelector<HTMLElement>('.progress');
  const base: CheckoutTransaction = {
    id: 'pay_demo',
    operator: checkout.dataset.operator ?? 'mtn_momo',
    amount: Number(checkout.dataset.amount ?? 15000),
    currency: checkout.dataset.currency ?? 'XAF',
    phone: checkout.dataset.phone ?? '+237670000000',
    reference: checkout.dataset.reference ?? 'CMD-1042',
    status: 'pending',
    expires_at: new Date(Date.now() + 4 * 60_000).toISOString(),
  };
  checkout.transaction = base;
  let outcome: 'succeeded' | 'failed' = 'succeeded';
  let shown = 0;
  let lines: string[] = [];

  const time = (s: number) => `09:41:${String(s).padStart(2, '0')}`;
  const logFor = (step: number) => {
    const paid = outcome === 'succeeded';
    const all = [
      `<time>${time(2)}</time><span>POST /v1/payments <span class="ok">201</span></span><span class="sub">pay_demo · 15000 XAF · pending</span>`,
      `<time>${time(2)}</time><span>→ MTN MoMo</span><span class="sub">request to +237 6••••••00</span>`,
      `<time>${time(9)}</time><span>← MTN MoMo <span class="${paid ? 'ok' : 'ko'}">${paid ? 'SUCCESSFUL' : 'REJECTED'}</span></span>`,
      `<time>${time(9)}</time><span>POST /webhooks <span class="ok">200</span></span><span class="sub"><span class="ev">payment.${outcome}</span> · signed</span>`,
    ];
    return all.slice(0, [1, 2, 3, 4][step - 1]);
  };
  const render = (step: number) => {
    if (step === shown) return;
    shown = step;
    flow.dataset.step = String(step);
    for (const [i, b] of beats.entries()) b.classList.toggle('on', i === step - 1);
    flow.dataset.phase = step === 1 ? 'idle' : step === 2 ? 'ring' : 'done';
    const settled = step >= 3;
    const status = settled ? outcome : 'pending';
    if (checkout.transaction?.status !== status) checkout.transaction = { ...base, status };
    if (done) done.textContent = outcome === 'succeeded' ? 'Paiement confirmé' : 'Paiement refusé';
    const tone = settled ? (outcome === 'succeeded' ? 'paid' : 'ko') : '';
    for (const [i, w] of wires.entries()) {
      w.classList.toggle('on', i === 0 ? step >= 2 : step >= 4);
      w.classList.toggle('paid', tone === 'paid');
      w.classList.toggle('ko', tone === 'ko');
    }
    // The log only appends what is new, so lines animate once; rewinding trims it.
    const next = logFor(step);
    if (!log) return;
    const keep = lines.findIndex((l, i) => l !== next[i]);
    const common = keep === -1 ? Math.min(lines.length, next.length) : keep;
    while (log.children.length > common) log.lastElementChild?.remove();
    for (const l of next.slice(common)) {
      const li = document.createElement('li');
      li.innerHTML = l;
      log.append(li);
    }
    lines = next;
  };
  const progress = () => {
    const r = story.getBoundingClientRect();
    const total = r.height - innerHeight;
    return Math.min(1, Math.max(0, -r.top / Math.max(1, total)));
  };
  let ticking = false;
  const update = () => {
    ticking = false;
    const p = progress();
    bar?.style.setProperty('--p', String(p));
    render(p < 0.22 ? 1 : p < 0.48 ? 2 : p < 0.74 ? 3 : 4);
  };
  addEventListener('scroll', () => {
    if (!ticking) requestAnimationFrame(update);
    ticking = true;
  }, { passive: true });
  addEventListener('resize', update);
  update();

  // Taking the phone: the visitor chooses the ending, and the story moves on to it.
  for (const b of story.querySelectorAll<HTMLElement>('[data-outcome]')) {
    b.addEventListener('click', () => {
      outcome = b.dataset.outcome as 'succeeded' | 'failed';
      shown = 0;
      const top = story.getBoundingClientRect().top + scrollY;
      scrollTo({ top: top + (story.offsetHeight - innerHeight) * 0.6, behavior: motion ? 'smooth' : 'auto' });
      update();
    });
  }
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
