import { css } from 'lit';

/*
 * One field, one shape: a soft well (no hard border) with the three major corners and the minor
 * one bottom left. Text, leading and trailing labels and the select chevron all sit on the same 21px inset,
 * so the field is symmetric: the chevron is as far from the right edge as the text is from the
 * left. The chevron is drawn here, on the golden ratio (10 x 6.18), never by the browser.
 */
export const fieldStyles = css`
  :host { --inset: var(--pas-space-6); gap: var(--pas-space-4); }
  ::slotted(label) { font-size: var(--pas-font-size-caption); font-weight: var(--pas-font-weight-semibold); letter-spacing: 0.01em; color: var(--pas-color-text); }
  ::slotted([slot='description']) { font-size: var(--pas-font-size-caption); line-height: 1.5; color: var(--pas-color-text-muted); }
  :host([error]) ::slotted([slot='description']) { color: var(--pas-color-danger); font-weight: var(--pas-font-weight-medium); }
  ::slotted(input), ::slotted(select), ::slotted(textarea) {
    height: var(--pas-size-control-lg);
    border-radius: var(--pas-shape-input);
    /* A tint of the text colour, so the well reads on any surface, light or dark. */
    background: color-mix(in srgb, var(--pas-color-text) 6%, transparent);
    box-shadow: inset 0 0 0 1px transparent;
    color: var(--pas-color-text);
    font: var(--pas-font-weight-medium) max(16px, var(--pas-font-size-body)) / 1.2 var(--pas-font-family-sans);
    transition: background-color var(--pas-duration-fast) var(--pas-easing-out), box-shadow var(--pas-duration-fast) var(--pas-easing-out);
  }
  ::slotted(textarea) { height: auto; min-height: calc(var(--pas-size-control-lg) * 1.618); padding-block: var(--pas-space-5); }
  ::slotted(:hover) { box-shadow: inset 0 0 0 1px var(--pas-color-line-strong); }
  ::slotted(:focus-visible) { outline: none; background: var(--pas-color-surface); color: var(--ground-text); box-shadow: inset 0 0 0 2px var(--pas-color-focus), 0 0 0 4px var(--pas-color-info-surface); }
  ::slotted(:disabled) { opacity: 0.55; cursor: not-allowed; }
  :host([error]) ::slotted(input), :host([error]) ::slotted(select), :host([error]) ::slotted(textarea) { background: var(--pas-color-danger-surface); color: var(--ground-text); box-shadow: inset 0 0 0 1.5px var(--pas-color-danger); }
  .chevron { color: var(--pas-color-text-muted); }
  .affix { font: var(--pas-font-weight-medium) max(16px, var(--pas-font-size-body)) / 1.2 var(--pas-font-family-sans); color: var(--pas-color-text-muted); }
  :host([error]) .chevron, :host([error]) .affix { color: var(--ground-muted); }
  /* Micro-motion: the label and the chevron answer the focus, an error nudges the field once. */
  ::slotted(label), .chevron, .affix { transition: color var(--pas-duration-fast) var(--pas-easing-out), transform var(--pas-duration-fast) var(--pas-easing-out); }
  :host(:focus-within) ::slotted(label) { color: var(--pas-color-focus); }
  :host(:focus-within) .chevron { color: var(--pas-color-focus); transform: translateY(2px); }
  :host(:focus-within) .affix { color: var(--ground-text); }
  :host([error]) ::slotted(label) { color: var(--pas-color-danger); }
  @media (prefers-reduced-motion: no-preference) {
    :host([error]) .control { animation: pas-nudge 377ms var(--pas-easing-out); }
    :host([error]) ::slotted([slot='description']) { animation: pas-rise 233ms var(--pas-easing-out); }
    @keyframes pas-nudge { 0%, 100% { transform: none; } 25% { transform: translateX(-3px); } 50% { transform: translateX(3px); } 75% { transform: translateX(-1px); } }
    @keyframes pas-rise { from { opacity: 0; transform: translateY(-3px); } }
  }
  @media (prefers-reduced-motion: reduce) {
    ::slotted(*), .chevron, .affix { transition: none !important; }
  }
`;

/** Padding of the control beside an affix this wide: the inset, the affix, then a gap. */
export const affixPadding = (width: number) => `calc(var(--pas-space-6) + ${width + 8}px)`;
