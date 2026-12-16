import { LitElement } from 'lit';
import { defineOnce } from '../../internal/define.js';
import { base } from '../../internal/styles.js';
import type { Status, StatusUiModel } from './models/statusUiModel.js';
import { statusLayout } from './primitives/statusPrimitive.js';
import { statusStyles } from './variants/status.styles.js';
import { statusBadge } from './variants/statusVariants.js';

/** Words of the developer surfaces, in English like the API. Customer pages fill the slot. */
const LABELS: Record<Status, string> = { pending: 'Pending', unconfirmed: 'Unconfirmed', succeeded: 'Succeeded', failed: 'Failed', expired: 'Expired' };

/** Transaction status. Color plus icon plus word, so it never depends on color alone. */
export class PasStatus extends LitElement {
  static override properties = { status: { reflect: true } };
  static override styles = [base, statusLayout, statusStyles];
  declare status: Status;

  constructor() {
    super();
    this.status = 'pending';
  }

  private get model(): StatusUiModel {
    return { kind: 'badge', status: this.status, text: LABELS[this.status] };
  }

  /** A status that changes under the user's eyes settles in, so the change is noticed. */
  override updated(changed: Map<string, unknown>) {
    if (changed.get('status') === undefined || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const duration = Number.parseFloat(getComputedStyle(this).getPropertyValue('--pas-duration-slow')) || 340;
    this.renderRoot.querySelector('.s')?.animate([{ opacity: 0.4, transform: 'scale(0.94)' }, { opacity: 1, transform: 'none' }], {
      duration,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    });
  }

  override render() {
    return statusBadge(this.model);
  }
}

defineOnce('pas-status', PasStatus);
