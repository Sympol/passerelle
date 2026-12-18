/**
 * A list that scrolls inside a card (the 14 endings) shows as many rows as the screen leaves room for, and a half,
 * from 3½ to 7½: the card then ends on screen with what follows the list. The half row says there is more.
 * The card is measured where it stays: its sticky top when it sticks, else where the page puts it.
 * Sets `--rows` on the list. Call it on load and when the window changes, never on a choice, so the list never jumps.
 */
export function fitRows(list: HTMLElement, card: Element) {
  if (!list.offsetHeight) return;
  const token = (name: string) => parseFloat(getComputedStyle(list).getPropertyValue(name));
  const style = getComputedStyle(card);
  const box = list.getBoundingClientRect();
  const frame = card.getBoundingClientRect();
  const top = style.position === 'sticky' ? parseFloat(style.top) : frame.top + scrollY;
  const room = innerHeight - top - (box.top - frame.top) - (frame.bottom - box.bottom) - token('--pas-space-6');
  list.style.setProperty('--rows', String(Math.min(7.5, Math.max(3.5, Math.floor(room / token('--pas-size-control-sm') - 0.5) + 0.5))));
}
