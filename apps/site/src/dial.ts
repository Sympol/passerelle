// The simulator's 14 endings. The last 4 digits of the number choose one, and the line draws it:
// a detour, a dead end, two arrivals, a gap nobody can see through.
import { ENDINGS, type Ending } from '@nativia/passerelle-ui';

/** What plays once when the section comes into view: one of each kind, then back to a payment that works. */
const TOUR = ['0001', '0004', '0005', '0003', '0000'];

export function dial(root: HTMLElement, motion: boolean) {
  const digits = [...root.querySelectorAll<HTMLElement>('[data-last] > b')];
  const route = root.querySelector<SVGGElement>('[data-route]');
  const out = root.querySelector<HTMLElement>('[data-out]');
  const [title, text, event] = out?.children ?? [];
  const stops = root.querySelector<HTMLElement>('[data-stops]');
  const inputs = [...root.querySelectorAll<HTMLInputElement>('[data-stops] input')];
  if (!route || !out || !stops || !title || !text || !event) return;

  // On a phone the stops slide, and the one in the middle is chosen. On a wide screen nothing scrolls and this does nothing.
  let heading: number | undefined;
  const width = () => inputs[0]?.parentElement?.offsetWidth ?? 1;
  const centre = (behavior: ScrollBehavior) => {
    heading = inputs.findIndex((input) => input.checked);
    stops.scrollTo({ left: heading * width(), behavior });
  };

  const path = (d: string, kind = '') => `<path ${kind ? `class="${kind}"` : 'pathLength="1"'} d="${d}"/>`;
  const drawing = (kind: 'wide' | 'tall', { line, unseen = [], stops = [] }: Pick<Ending, 'line' | 'unseen' | 'stops'>) =>
    `<g class="${kind}">${line.map((d) => path(d)).join('')}${unseen.map((d) => path(d, 'dash')).join('')}${stops.map((p) => path(`M${p}h0`, 'stop')).join('')}</g>`;
  let shown = '';
  const show = (suffix: string) => {
    const ending = ENDINGS[suffix];
    if (!ending) return;
    root.dataset.tone = ending.tone;
    for (const [i, b] of digits.entries()) {
      const digit = suffix[i] ?? '';
      if (b.textContent === digit) continue;
      b.textContent = digit;
      if (motion) b.animate([{ transform: 'translateY(0.38em)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, delay: Math.max(0, i - 2) * 55, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' });
    }
    route.innerHTML = drawing('wide', ending) + (ending.tall ? drawing('tall', ending.tall) : '');
    title.textContent = ending.title;
    text.textContent = ending.text;
    event.textContent = ending.event;
    shown = suffix;
    const stop = inputs.find((input) => input.value === suffix);
    if (stop) stop.checked = true;
  };

  // The browser may restore an earlier choice.
  show(root.querySelector<HTMLInputElement>('input:checked')?.value ?? '0000');

  let timer: ReturnType<typeof setInterval> | undefined;
  const stopTour = () => {
    clearInterval(timer);
    played.disconnect();
  };
  const played = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting) return;
      played.disconnect();
      const left = [...TOUR];
      timer = setInterval(() => {
        const next = left.shift();
        if (!next) return clearInterval(timer);
        show(next);
        centre('smooth');
      }, 2600);
    },
    { threshold: 0.6 },
  );
  const cross = root.querySelector('.cross');
  if (motion && cross) played.observe(cross);
  // The visitor's own choice ends the tour, and only their choices are read out. Scrolling the page past it does not.
  for (const type of ['focusin', 'change']) root.addEventListener(type, stopTour, { once: true });
  root.addEventListener('change', (e) => {
    out.setAttribute('aria-live', 'polite');
    show((e.target as HTMLInputElement).value);
    centre(motion ? 'smooth' : 'auto');
  });

  new ResizeObserver(() => centre('auto')).observe(stops);
  const take = () => {
    heading = undefined;
    stopTour();
  };
  stops.addEventListener('pointerdown', take);
  stops.addEventListener('wheel', (e) => e.deltaX && take(), { passive: true });
  stops.addEventListener('scroll', () => {
    const middle = Math.round(stops.scrollLeft / width());
    // On its way to a stop chosen by a tap, a key or the tour: the ones it passes are not choices.
    if (heading !== undefined) {
      if (middle === heading) heading = undefined;
      return;
    }
    const suffix = inputs[middle]?.value;
    if (suffix && suffix !== shown) show(suffix);
  }, { passive: true });
}
