import { css } from 'lit';
import { ownGround } from '../../../internal/styles.js';

/** Each variant, padding and radius to its tokens. */
export const surfaceStyles = css`
  .s { ${ownGround} border-radius: var(--pas-shape-card); background: var(--pas-color-surface); color: var(--pas-color-text); }
  :host([padding='0']) .s { padding: 0; }
  :host([padding='4']) .s { padding: var(--pas-space-4); }
  :host([padding='5']) .s { padding: var(--pas-space-5); }
  :host([padding='6']) .s { padding: var(--pas-space-6); }
  :host([padding='7']) .s { padding: var(--pas-space-7); }
  :host([padding='8']) .s { padding: var(--pas-space-8); }
  :host([radius='none']) .s { border-radius: 0; }
  :host([radius='input']) .s { border-radius: var(--pas-shape-input); }
  :host([radius='button']) .s { border-radius: var(--pas-shape-card); }
  :host([radius='sheet']) .s { border-radius: var(--pas-shape-sheet); }
  :host([variant='raised']) .s { box-shadow: var(--pas-shadow-raised); }
  :host([variant='sunken']) .s { background: var(--pas-color-surface-sunken); }
  :host([variant='inverse']) .s {
    /* Empty, not missing: see the base styles. */
    --pas-in-inverse: ;
    --pas-color-text: var(--pas-color-text-inverse);
    --pas-color-text-muted: var(--pas-color-text-inverse-muted);
    background: var(--pas-color-surface-inverse);
  }
  :host([variant='glass']) .s {
    background: var(--pas-color-glass);
    backdrop-filter: blur(var(--pas-blur-glass)) saturate(1.4);
    -webkit-backdrop-filter: blur(var(--pas-blur-glass)) saturate(1.4);
    box-shadow: inset 0 0 0 1px var(--pas-color-glass-edge), var(--pas-shadow-overlay);
  }
  :host([variant='success']) .s { background: var(--pas-color-success-surface); }
  :host([variant='pending']) .s { background: var(--pas-color-pending-surface); }
  :host([variant='danger']) .s { background: var(--pas-color-danger-surface); }
  :host([variant='info']) .s { background: var(--pas-color-info-surface); }
`;
