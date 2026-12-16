import { LitElement } from 'lit';
import { defineOnce } from '../../internal/define.js';
import { base } from '../../internal/styles.js';
import type { CrossingState, CrossingUiModel } from './models/crossingUiModel.js';
import { crossingLayout } from './primitives/crossingPrimitive.js';
import { crossingStyles } from './variants/crossing.styles.js';
import { crossingStatus } from './variants/crossingVariants.js';

const LABELS: Record<CrossingState, string> = { idle: '', pending: 'Waiting for the customer', unconfirmed: 'Awaiting confirmation', succeeded: 'Paid', failed: 'Failed', expired: 'Expired' };

/**
 * The symbol as a status: the customer's bank on the left, the merchant's on the right.
 * `pending`: the customer's bank waits in slate while the merchant's breathes at the golden
 * point. `unconfirmed`: the same slate, still: the outcome is not known yet. `succeeded`: both turn green and the merchant's bank rises into place (the only
 * 890ms motion of the system). `failed`: the banks part, in red. `expired`: they fade.
 * With `prefers-reduced-motion` the states change without moving.
 */
export class PasCrossing extends LitElement {
  static override properties = { state: { reflect: true }, label: {} };
  static override styles = [base, crossingLayout, crossingStyles];
  declare state: CrossingState;
  /** Accessible name. Defaults to an English word for the state. */
  declare label: string | undefined;

  constructor() {
    super();
    this.state = 'idle';
  }

  private get model(): CrossingUiModel {
    return { kind: 'status', label: this.label ?? LABELS[this.state] };
  }

  override render() {
    return crossingStatus(this.model);
  }
}

defineOnce('pas-crossing', PasCrossing);
