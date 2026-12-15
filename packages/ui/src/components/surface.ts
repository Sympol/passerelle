import { css, LitElement } from 'lit';
import { html, unsafeStatic } from 'lit/static-html.js';
import { defineOnce } from '../internal/define.js';
import { base } from '../internal/styles.js';

const TAGS = ['div', 'section', 'article', 'aside', 'header', 'footer', 'nav', 'main'] as const;

export type SurfaceVariant = 'plain' | 'raised' | 'sunken' | 'inverse' | 'glass' | 'success' | 'pending' | 'danger' | 'info';

/**
 * Polymorphic container. One component for every block of the interface: its `variant`
 * says how it sits on the page, `as` says what it is, `padding` follows the Fibonacci space scale.
 * `glass` is meant for things that sit over moving content (bars, sheets), not static cards.
 */
export class PasSurface extends LitElement {
  static override properties = {
    variant: { reflect: true },
    as: {},
    padding: { reflect: true },
    radius: { reflect: true },
  };
  declare variant: SurfaceVariant;
  declare as: (typeof TAGS)[number];
  declare padding: '0' | '4' | '5' | '6' | '7' | '8';
  declare radius: 'none' | 'input' | 'button' | 'card' | 'sheet';

  constructor() {
    super();
    this.variant = 'plain';
    this.as = 'div';
    this.padding = '6';
    this.radius = 'card';
  }

  static override styles = [
    base,
    css`
      :host { display: block; }
      .s { height: 100%; border-radius: var(--pas-radius-card); background: var(--pas-color-surface); color: var(--pas-color-text); }
      :host([padding='0']) .s { padding: 0; }
      :host([padding='4']) .s { padding: var(--pas-space-4); }
      :host([padding='5']) .s { padding: var(--pas-space-5); }
      :host([padding='6']) .s { padding: var(--pas-space-6); }
      :host([padding='7']) .s { padding: var(--pas-space-7); }
      :host([padding='8']) .s { padding: var(--pas-space-8); }
      :host([radius='none']) .s { border-radius: 0; }
      :host([radius='input']) .s { border-radius: var(--pas-radius-input); }
      :host([radius='button']) .s { border-radius: var(--pas-radius-button); }
      :host([radius='sheet']) .s { border-radius: var(--pas-radius-sheet); }
      :host([variant='raised']) .s { box-shadow: var(--pas-shadow-raised); }
      :host([variant='sunken']) .s { background: var(--pas-color-surface-sunken); }
      :host([variant='inverse']) .s { background: var(--pas-color-surface-inverse); color: var(--pas-color-text-inverse); --pas-color-text: var(--pas-color-text-inverse); }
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
    `,
  ];

  override render() {
    const tag = unsafeStatic(TAGS.includes(this.as) ? this.as : 'div');
    return html`<${tag} class="s" part="surface"><slot></slot></${tag}>`;
  }
}

defineOnce('pas-surface', PasSurface);
