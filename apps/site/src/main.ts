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

// The demo is the real component. The buttons beside it play the customer's phone,
// because on mobile money the confirmation always happens on the phone, never on the page.
for (const checkout of document.querySelectorAll<PasCheckout>('pas-checkout[data-demo]')) {
  const ttl = 4 * 60_000;
  const fresh = (): CheckoutTransaction => ({
    id: 'pay_demo',
    operator: checkout.dataset.operator ?? 'mtn_momo',
    amount: Number(checkout.dataset.amount ?? 15000),
    currency: checkout.dataset.currency ?? 'XAF',
    phone: checkout.dataset.phone ?? '+237670000000',
    reference: checkout.dataset.reference ?? 'CMD-1042',
    status: 'pending',
    expires_at: new Date(Date.now() + ttl).toISOString(),
  });
  checkout.transaction = fresh();
  const controls = checkout.parentElement?.querySelector<HTMLElement>('[data-demo-controls]');
  let timer: ReturnType<typeof setTimeout> | undefined;
  for (const b of controls?.querySelectorAll<HTMLElement>('[data-outcome]') ?? []) {
    b.addEventListener('click', () => {
      if (!controls || checkout.transaction?.status !== 'pending') return;
      checkout.transaction = { ...checkout.transaction, status: b.dataset.outcome as CheckoutTransaction['status'] };
      controls.toggleAttribute('data-settled', true);
      clearTimeout(timer);
      timer = setTimeout(() => {
        checkout.transaction = fresh();
        controls.toggleAttribute('data-settled', false);
      }, 4200);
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
