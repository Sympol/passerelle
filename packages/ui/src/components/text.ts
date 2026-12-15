import { css, LitElement } from 'lit';
import { html, unsafeStatic } from 'lit/static-html.js';
import { defineOnce } from '../internal/define.js';
import { base, numeric } from '../internal/styles.js';

const TAGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'span', 'div', 'strong'] as const;
type Tag = (typeof TAGS)[number];

export type TextVariant =
  | 'display-xl'
  | 'display-l'
  | 'display-m'
  | 'display-s'
  | 'headline'
  | 'title'
  | 'lead'
  | 'body'
  | 'caption'
  | 'code';
export type TextTone = 'default' | 'muted' | 'inverse' | 'success' | 'pending' | 'danger' | 'info';

/**
 * Polymorphic typography. `variant` decides how it looks, `as` decides what it is for
 * assistive technology and SEO. A title can be an h1 on one page and an h3 on another.
 *
 * @example <pas-text variant="display-m" as="h1">Accept mobile money</pas-text>
 */
export class PasText extends LitElement {
  static override properties = {
    variant: { reflect: true },
    as: {},
    tone: { reflect: true },
    weight: { reflect: true },
    numeric: { type: Boolean, reflect: true },
  };
  declare variant: TextVariant;
  declare as: Tag;
  declare tone: TextTone;
  declare weight: 'regular' | 'medium' | 'semibold' | 'bold' | 'black' | undefined;
  declare numeric: boolean;

  constructor() {
    super();
    this.variant = 'body';
    this.as = 'span';
    this.tone = 'default';
    this.numeric = false;
  }

  static override styles = [
    base,
    numeric,
    css`
      :host { display: block; }
      :host([variant='caption']), :host([variant='code']) { display: inline; }
      .t { margin: 0; font: inherit; color: var(--pas-color-text); letter-spacing: var(--pas-font-tracking-normal); }
      .display-xl, .display-l, .display-m, .display-s, .headline {
        font-weight: var(--pas-font-weight-semibold);
        line-height: var(--pas-font-line-height-tight);
        letter-spacing: var(--pas-font-tracking-tight);
        text-wrap: balance;
      }
      .display-xl { font-size: var(--pas-font-size-display-xl); font-weight: var(--pas-font-weight-bold); }
      .display-l { font-size: var(--pas-font-size-display-l); }
      .display-m { font-size: var(--pas-font-size-display-m); }
      .display-s { font-size: var(--pas-font-size-display-s); }
      .headline { font-size: var(--pas-font-size-headline); }
      .title { font-size: var(--pas-font-size-title); font-weight: var(--pas-font-weight-semibold); line-height: var(--pas-font-line-height-snug); }
      .lead { font-size: var(--pas-font-size-lead); line-height: var(--pas-font-line-height-normal); text-wrap: pretty; }
      .body { font-size: var(--pas-font-size-body); line-height: var(--pas-font-line-height-normal); text-wrap: pretty; }
      .caption { font-size: var(--pas-font-size-caption); line-height: var(--pas-font-line-height-snug); font-weight: var(--pas-font-weight-medium); }
      .code { font-family: var(--pas-font-family-mono); font-size: 0.92em; }
      :host([tone='muted']) .t { color: var(--pas-color-text-muted); }
      :host([tone='inverse']) .t { color: var(--pas-color-text-inverse); }
      :host([tone='success']) .t { color: var(--pas-color-success); }
      :host([tone='pending']) .t { color: var(--pas-color-pending); }
      :host([tone='danger']) .t { color: var(--pas-color-danger); }
      :host([tone='info']) .t { color: var(--pas-color-info); }
      :host([weight='regular']) .t { font-weight: var(--pas-font-weight-regular); }
      :host([weight='medium']) .t { font-weight: var(--pas-font-weight-medium); }
      :host([weight='semibold']) .t { font-weight: var(--pas-font-weight-semibold); }
      :host([weight='bold']) .t { font-weight: var(--pas-font-weight-bold); }
      :host([weight='black']) .t { font-weight: var(--pas-font-weight-black); }
    `,
  ];

  override render() {
    const tag = unsafeStatic(TAGS.includes(this.as) ? this.as : 'span');
    return html`<${tag} class="t ${this.variant} ${this.numeric ? 'numeric' : ''}" part="text"><slot></slot></${tag}>`;
  }
}

defineOnce('pas-text', PasText);
