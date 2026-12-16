import { css } from 'lit';

/** Each variant, size and state to its tokens. */
export const buttonStyles = css`
  .b {
    gap: var(--pas-space-4);
    height: var(--pas-size-control-md);
    padding: 0 var(--pas-space-6);
    font: var(--pas-font-weight-semibold) var(--pas-font-size-body) / 1 var(--pas-font-family-sans);
    transition: border-radius var(--pas-duration-base) var(--pas-easing-out), transform var(--pas-duration-fast) var(--pas-easing-out);
  }
  .b::before { transition: clip-path var(--pas-duration-base) var(--pas-easing-out); }
  .b:focus-visible { outline: 2px solid var(--pas-color-focus); outline-offset: 3px; }
  :host([size='sm']) .b { height: var(--pas-size-control-sm); padding: 0 var(--pas-space-5); font-size: var(--pas-font-size-caption); }
  :host([size='lg']) .b { height: var(--pas-size-control-lg); padding: 0 var(--pas-space-7); font-size: var(--pas-font-size-lead); }
  :host([variant='primary']) .b { background: var(--pas-color-primary); color: var(--pas-color-on-primary); }
  /* The primary's minor corner is top left; every other variant mirrors it, bottom right. */
  :host { --fill: var(--pas-color-primary-hover); --from: 0 0; --shape: var(--pas-shape-button); --crossed: var(--pas-shape-button-secondary); --cross: calc(var(--pas-duration-slow) * 1.618); }
  :host(:not([variant='primary'])) { --fill: color-mix(in srgb, var(--pas-color-brand) 21%, transparent); --from: 100% 100%; --shape: var(--pas-shape-button-secondary); --crossed: var(--pas-shape-button); }
  :host([variant='secondary']) .b { background: var(--pas-color-secondary); color: var(--pas-color-on-secondary); }
  :host([variant='ghost']) .b { color: var(--pas-color-text); }
  :host([variant='glass']) .b {
    background: var(--pas-color-glass);
    color: var(--pas-color-text);
    backdrop-filter: blur(var(--pas-blur-glass)) saturate(1.4);
    -webkit-backdrop-filter: blur(var(--pas-blur-glass)) saturate(1.4);
    box-shadow: inset 0 0 0 1px var(--pas-color-glass-edge);
  }
  @media (hover: hover) and (pointer: fine) {
    .b:hover { border-radius: var(--crossed); transition-duration: var(--cross), var(--pas-duration-fast); }
    .b:hover::before { clip-path: circle(142% at var(--from)); transition-duration: var(--cross); }
  }
  .b:active { transform: scale(0.97); transition-duration: var(--cross), var(--pas-duration-instant); }
  .b:active::before { clip-path: circle(142% at var(--from)); transition-duration: var(--cross); }
  :host([disabled]), :host([loading]) { --crossed: var(--shape); }
  :host([disabled]) .b, :host([loading]) .b { cursor: default; opacity: 0.55; transform: none; }
  :host([disabled]) .b::before, :host([loading]) .b::before { content: none; }
  .spinner { animation: spin var(--pas-duration-crossing) linear infinite; }
  @keyframes spin { to { transform: rotate(1turn); } }
`;
