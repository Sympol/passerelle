import { css, html, nothing } from 'lit';

/**
 * `--fill` is the colour that fills the button under the pointer, `--from` the corner it grows
 * from, `--shape` and `--crossed` its corners before and after. The variant gives all four.
 */
export const buttonLayout = css`
  :host { display: inline-flex; }
  :host([full]) { display: flex; }
  .b {
    all: unset;
    box-sizing: border-box;
    flex: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--shape);
    cursor: pointer;
    user-select: none;
    white-space: nowrap;
    position: relative;
    isolation: isolate;
  }
  /* Under the pointer, a quarter disc (the symbol's bank) grows from the minor corner and
     fills the button, while that corner crosses to the opposite side. 142% reaches the far corner. */
  .b::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    border-radius: inherit;
    background: var(--fill);
    clip-path: circle(0 at var(--from));
  }
  .spinner { width: 1em; height: 1em; border-radius: 50%; border: 2px solid currentColor; border-right-color: transparent; }
  ::slotted(svg) { width: 1.1em; height: 1.1em; }
`;

const content = (loading: boolean) =>
  html`${loading ? html`<span class="spinner" aria-hidden="true"></span>` : nothing}<slot name="start"></slot><slot></slot><slot name="end"></slot>`;

interface ControlProps {
  label?: string;
  disabled: boolean;
  loading: boolean;
  onClick: (e: Event) => void;
}

export const buttonPrimitive = ({ label, disabled, loading, onClick }: ControlProps) =>
  html`<button class="b" part="control" type="button" aria-label=${label ?? nothing} ?disabled=${disabled} aria-busy=${loading ? 'true' : nothing} @click=${onClick}>${content(loading)}</button>`;

export const linkPrimitive = ({ label, disabled, loading, onClick, href, target }: ControlProps & { href: string; target?: string }) =>
  html`<a class="b" part="control" aria-label=${label ?? nothing} href=${href} target=${target ?? nothing} rel=${target === '_blank' ? 'noopener' : nothing} aria-disabled=${disabled ? 'true' : nothing} @click=${onClick}>${content(loading)}</a>`;
