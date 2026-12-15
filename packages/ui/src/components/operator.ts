import { css, html, LitElement, svg } from 'lit';
import { ARCH_PATH } from '../internal/arch.js';
import { operatorInfo } from '../internal/operators.js';
import { defineOnce } from '../internal/define.js';
import { base, visuallyHidden } from '../internal/styles.js';

/**
 * An operator: a pillar of the bridge in the operator's own color, and its name.
 * We never draw operator logos: they are trademarks of their owners.
 */
export class PasOperator extends LitElement {
  static override properties = { operator: { reflect: true }, compact: { type: Boolean, reflect: true } };
  declare operator: string;
  declare compact: boolean;

  constructor() {
    super();
    this.operator = 'mtn_momo';
    this.compact = false;
  }

  static override styles = [
    base,
    visuallyHidden,
    css`
      :host { display: inline-flex; align-items: center; gap: var(--pas-space-4); font-weight: var(--pas-font-weight-semibold); font-size: var(--pas-font-size-body); }
      .mark { width: var(--pas-size-control-sm); height: var(--pas-size-control-sm); border-radius: var(--pas-radius-button); background: var(--pas-color-surface-sunken); display: grid; place-items: center; flex: none; }
      svg { width: var(--pas-space-6); aspect-ratio: 2 / 1; overflow: visible; }
      path { fill: none; stroke-width: 12; stroke-linecap: round; }
    `,
  ];

  override render() {
    const info = operatorInfo(this.operator);
    return html`<span class="mark" part="mark" aria-hidden="true"><svg viewBox="0 0 100 50">${svg`<path d=${ARCH_PATH} style="stroke:${info.color}" />`}</svg></span><span class=${this.compact ? 'vh' : ''}>${info.name}</span>`;
  }
}

defineOnce('pas-operator', PasOperator);
