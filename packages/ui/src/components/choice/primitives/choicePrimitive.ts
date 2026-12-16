import { css, html, nothing } from 'lit';
import { live } from 'lit/directives/live.js';

/** A row of tiles over native radios, so arrows, forms and screen readers work as everywhere. */
export const choiceLayout = css`
  :host { display: block; }
  .group { display: flex; flex-wrap: wrap; }
  .tile { position: relative; display: flex; align-items: center; justify-content: center; flex: none; white-space: nowrap; cursor: pointer; }
  .tile input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
  .icon { display: grid; place-items: center; flex: none; pointer-events: none; }
  .name { pointer-events: none; }
  ::slotted(*) { display: block; overflow: visible; }
`;

interface TileProps {
  value: string;
  label: string;
  checked: boolean;
  named: boolean;
}

interface ChoiceProps {
  label: string;
  className: string;
  tiles: readonly TileProps[];
  onChange: (e: Event) => void;
}

export const choicePrimitive = ({ label, className, tiles, onChange }: ChoiceProps) =>
  html`<div class="group ${className}" part="group" role="radiogroup" aria-label=${label} @change=${onChange}>
    ${tiles.map(
      (t) => html`<label class="tile" part="tile" title=${t.named ? nothing : t.label}>
        <input type="radio" name="choice" value=${t.value} aria-label=${t.label} .checked=${live(t.checked)} />
        <span class="icon" aria-hidden="true"><slot name=${t.value}></slot></span>${t.named ? html`<span class="name" aria-hidden="true">${t.label}</span>` : nothing}
      </label>`,
    )}
  </div>`;
