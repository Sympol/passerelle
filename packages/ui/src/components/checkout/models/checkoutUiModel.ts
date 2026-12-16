import type { Lang } from '../../../internal/i18n.js';
import type { CrossingState } from '../../crossing/models/crossingUiModel.js';

export interface CheckoutRowUiModel {
  readonly label: string;
  readonly value: string;
  /** Set in mono, like every number and reference. */
  readonly number: boolean;
}

/** What a customer sees while paying, in finished text. A missing field is a line that is not shown. */
export type CheckoutUiModel = {
  readonly kind: 'payment';
  readonly lang: Lang;
  readonly operator: string;
  readonly marks: 'logos' | 'neutral';
  readonly merchant?: { readonly caption: string; readonly name: string };
  readonly crossing: { readonly state: CrossingState; readonly label: string };
  /** In the smallest unit, as `pas-amount` takes it. */
  readonly amount: number;
  readonly currency: string;
  readonly title: string;
  readonly instructions?: string;
  readonly countdown?: string;
  readonly resendLabel?: string;
  readonly rows: readonly CheckoutRowUiModel[];
  readonly safety?: string;
};
