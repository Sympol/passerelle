import { css } from 'lit';

/** Each variant, tone and weight to its tokens. */
export const textStyles = css`
  :host([variant='caption']), :host([variant='code']) { display: inline; }
  .t { color: var(--pas-color-text); letter-spacing: var(--pas-font-tracking-normal); }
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
`;
