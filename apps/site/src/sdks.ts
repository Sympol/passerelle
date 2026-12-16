// "My app is on Flutter. My server is on Laravel.": the visitor completes two sentences, and the
// code of each side follows. To add an SDK, add its logo to the choice and its panel to the code in
// index.html: names, choices and tile sizes are read from the page.
import type { PasChoice } from '@nativia/passerelle-ui';

/** Past this many choices the names no longer fit on one line. The tiles keep their logo, and the sentence says the name. */
const NAMED_MAX: Record<string, number> = { app: 5, server: 3 };
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

export function sdks(root: HTMLElement, motion: boolean) {
  // A key press answers at once: people who move through the choices with the arrows wait for nothing.
  let keyboard = false;
  addEventListener('keydown', () => { keyboard = true; }, true);
  addEventListener('pointerdown', () => { keyboard = false; }, true);

  for (const half of root.querySelectorAll<HTMLElement>('[data-half]')) {
    const side = half.dataset.half ?? '';
    const choice = half.querySelector<PasChoice>('pas-choice');
    const mark = half.querySelector<HTMLElement>('.mark');
    const word = half.querySelector<HTMLElement>('.word b');
    const logos = [...half.querySelectorAll<SVGSVGElement>('svg[slot]')];
    const panels = [...root.querySelectorAll<HTMLElement>(`.ground.${side} [data-sdk]`)];
    if (!choice || !mark || !word) continue;
    const kind = logos.length > (NAMED_MAX[side] ?? 3) ? 'icons' : 'named';
    const options = logos.map((svg) => ({ value: svg.slot, label: svg.dataset.name ?? svg.slot }));
    const label = half.querySelector('.sent > span')?.textContent ?? '';
    choice.classList.toggle('icons', kind === 'icons');

    const say = (value: string) => {
      const logo = logos.find((svg) => svg.slot === value);
      if (!logo) return;
      choice.model = { kind, label, options, value, corner: side === 'app' ? 'start' : 'end' };
      for (const svg of logos) svg.classList.toggle('away', svg === logo);
      for (const p of panels) p.classList.toggle('on', p.dataset.sdk === value);
      word.textContent = `${logo.dataset.name}.`;
      const copy = logo.cloneNode(true) as SVGSVGElement;
      copy.removeAttribute('slot');
      copy.classList.remove('away');
      mark.replaceChildren(copy);
      // Logos keep some air inside their own box: start the drawing on the edge of the column.
      const { width, height, y } = copy.viewBox.baseVal;
      copy.setAttribute('viewBox', `${copy.getBBox().x} ${y} ${width} ${height}`);
      copy.setAttribute('preserveAspectRatio', 'xMinYMid');
      return logo;
    };
    say(choice.dataset.first ?? options[0]?.value ?? '');

    choice.addEventListener('pas-choose', (e) => {
      const logo = say((e as CustomEvent<{ value: string }>).detail.value);
      if (!logo || !motion) return;
      for (const el of [mark, word]) for (const a of el.getAnimations()) a.cancel();
      if (keyboard) {
        for (const el of [mark, word]) el.animate([{ opacity: 0 }, { opacity: 1 }], 130);
        return;
      }
      // The logo leaves its tile for the sentence, then the name is written beside it.
      const from = logo.getBoundingClientRect();
      const to = mark.getBoundingClientRect();
      mark.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})` }, { transform: 'none' }], { duration: 550, easing: EASE });
      word.animate([{ clipPath: 'inset(-20% 100% -20% 0)' }, { clipPath: 'inset(-20% -5% -20% 0)' }], { duration: 340, delay: 130, easing: EASE, fill: 'backwards' });
    });
  }
}
