import { css } from 'lit';
import { ownGround } from '../../../internal/styles.js';

/** Each side to its tokens and its motion. */
export const sheetStyles = css`
  dialog {
    ${ownGround}
    /* The one bounce of the system: a panel making room overshoots a little, then settles. */
    --spring: cubic-bezier(0.34, 1.32, 0.64, 1);
    padding: var(--pas-space-6) var(--pas-space-7) var(--pas-space-7);
    color: var(--pas-color-text);
    background: var(--glass);
    backdrop-filter: blur(var(--pas-blur-glass)) saturate(1.5);
    -webkit-backdrop-filter: blur(var(--pas-blur-glass)) saturate(1.5);
    box-shadow: inset 0 0 0 1px var(--pas-color-glass-edge), var(--pas-shadow-overlay);
    opacity: 0;
    transition:
      transform var(--pas-duration-slow) var(--pas-easing-out),
      opacity var(--pas-duration-slow) var(--pas-easing-out),
      width calc(var(--pas-duration-slow) * var(--pas-ratio-golden)) var(--spring),
      overlay var(--pas-duration-slow) allow-discrete,
      display var(--pas-duration-slow) allow-discrete;
  }
  @starting-style { dialog[open] { opacity: 0; } }
  dialog::backdrop { background: var(--pas-color-scrim); opacity: 0; transition: opacity var(--pas-duration-slow) var(--pas-easing-out), overlay var(--pas-duration-slow) allow-discrete, display var(--pas-duration-slow) allow-discrete; }
  dialog[open]::backdrop { opacity: 1; }
  @starting-style { dialog[open]::backdrop { opacity: 0; } }

  :host([side='right']) dialog { inset: var(--pas-space-5) var(--pas-space-5) var(--pas-space-5) auto; width: min(var(--pas-size-sheet), calc(100vw - 2 * var(--pas-space-5))); height: auto; border-radius: var(--pas-shape-sheet); transform: translateX(var(--pas-space-8)); }
  @starting-style { :host([side='right']) dialog[open] { transform: translateX(var(--pas-space-8)); } }
  :host([side='bottom']) dialog { inset: auto 0 0 0; width: 100%; max-height: 89vh; border-radius: var(--pas-radius-sheet) var(--pas-radius-sheet) 0 0; transform: translateY(var(--pas-space-8)); }
  @starting-style { :host([side='bottom']) dialog[open] { transform: translateY(var(--pas-space-8)); } }
  :host([side='center']) dialog { inset: 0; margin: auto; width: min(var(--pas-size-sheet), calc(100vw - 2 * var(--pas-space-5))); height: fit-content; max-height: calc(100dvh - 2 * var(--pas-space-5)); border-radius: var(--pas-shape-sheet); transform: scale(0.98); }
  @starting-style { :host([side='center']) dialog[open] { transform: scale(0.98); } }

  /* Wide: what the panel held keeps its width as the minor side of a golden split; the major side is the new room. */
  :host([wide]:is([side='right'], [side='center'])) dialog { width: min(calc((var(--pas-size-sheet) - 2 * var(--pas-space-7)) * (1 + var(--pas-ratio-golden)) + 3 * var(--pas-space-7)), calc(100vw - 2 * var(--pas-space-5))); }

  /* After the side rules, and as specific, so the open state wins. */
  :host([side]) dialog[open] { opacity: 1; transform: none; }

  header { gap: var(--pas-space-5); margin-bottom: var(--pas-space-6); }
  h2 { font-size: var(--pas-font-size-title); font-weight: var(--pas-font-weight-semibold); line-height: var(--pas-font-line-height-snug); }
  @supports not (backdrop-filter: blur(1px)) { dialog { background: var(--pas-color-surface); } }
  @media (prefers-reduced-motion: reduce) { dialog, dialog::backdrop { transition: none; } }
`;
