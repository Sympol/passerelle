import { css, html } from 'lit';

/** `--inset` is the distance from the edge of the well to everything inside it. The variant gives it. */
export const fieldLayout = css`
  :host { display: grid; }
  .control { position: relative; display: grid; }
  ::slotted(input), ::slotted(select), ::slotted(textarea) {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    margin: 0;
    padding: 0 var(--inset);
    border: 0;
    appearance: none;
    -webkit-appearance: none;
  }
  ::slotted(textarea) { resize: vertical; }
  ::slotted(select) { padding-right: calc(var(--inset) * 2 + 10px); cursor: pointer; }
  /* Material's glyph fills 456 of its 960 box: at 21px it is 10px wide, and its right edge sits 5.5px inside the box. */
  .chevron { position: absolute; right: calc(var(--inset) - 5.5px); top: 50%; width: 21px; height: 21px; margin-top: -10.5px; fill: currentColor; pointer-events: none; display: none; }
  :host([data-kind='select']) .chevron { display: block; }
  .affix { position: absolute; top: 0; bottom: 0; display: flex; align-items: center; pointer-events: none; }
  .prefix { left: var(--inset); }
  .suffix { right: var(--inset); }
  .affix:empty { display: none; }
`;

export const fieldPrimitive = ({ leading, trailing }: { leading: string; trailing: string }) => html`<slot name="label"></slot>
      <div class="control">
        <slot></slot>
        <span class="affix prefix" aria-hidden="true">${leading}</span>
        <span class="affix suffix" aria-hidden="true">${trailing}</span>
        <svg class="chevron" viewBox="0 -960 960 960" aria-hidden="true"><path d="M469-358q-5-2-10-7L261-563q-9-9-8.5-21.5T262-606q9-9 21.5-9t21.5 9l175 176 176-176q9-9 21-8.5t21 9.5q9 9 9 21.5t-9 21.5L501-365q-5 5-10 7t-11 2q-6 0-11-2Z"/></svg>
      </div>
      <slot name="description"></slot>`;

// The label and the note live in the light DOM, next to the control, because ARIA references
// (`for`, `aria-describedby`) cannot cross a shadow root. These write them, like a template would.

export function labelPrimitive(el: HTMLLabelElement, { controlId, text, affix }: { controlId: string; text: string; affix: string }) {
  el.htmlFor = controlId;
  el.textContent = text;
  // Screen readers hear the unit or prefix with the label, e.g. "Amount, FCFA".
  if (!affix) return;
  const sr = document.createElement('span');
  sr.textContent = `, ${affix}`;
  sr.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
  el.append(sr);
}

export function notePrimitive(el: HTMLSpanElement, { text, alert }: { text: string; alert: boolean }) {
  el.textContent = text;
  el.hidden = !text;
  if (alert) el.setAttribute('role', 'alert');
  else el.removeAttribute('role');
}

export function controlPrimitive(el: HTMLElement, { noteId, invalid }: { noteId: string | null; invalid: boolean }) {
  if (noteId) el.setAttribute('aria-describedby', noteId);
  else el.removeAttribute('aria-describedby');
  if (invalid) el.setAttribute('aria-invalid', 'true');
  else el.removeAttribute('aria-invalid');
}
