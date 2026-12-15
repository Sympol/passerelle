/** Small helpers shared by the dashboard and the customer page. */

export const POLL_MS = 1500;

/**
 * Polls `run` every `POLL_MS`, never twice at the same time, and pauses while the tab is
 * hidden (no wasted requests on a phone in a pocket).
 */
export function poll(run: () => Promise<boolean | void>) {
  let busy = false;
  let stopped = false;
  const tick = async () => {
    if (busy || stopped || document.hidden) return;
    busy = true;
    try {
      if ((await run()) === false) stopped = true;
    } finally {
      busy = false;
    }
  };
  const timer = setInterval(tick, POLL_MS);
  document.addEventListener('visibilitychange', tick);
  void tick();
  return () => {
    stopped = true;
    clearInterval(timer);
    document.removeEventListener('visibilitychange', tick);
  };
}

/** The theme follows the system until the user picks one; the inline head script applies it before paint. */
export function currentTheme(): 'light' | 'dark' {
  const set = document.documentElement.dataset.theme;
  if (set === 'light' || set === 'dark') return set;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function toggleTheme() {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('pas-theme', next);
}
