import type { PasOperatorColors } from '../../../tokens/tokens.generated.js';

/** The mobile money brands the system can draw, by API id. */
export type PasOperatorBrand = keyof typeof PasOperatorColors;

/** The mark of an operator: its own logo, or Passerelle's neutral mark in its colour. */
export type OperatorMarkUiModel =
  | {
      /**
       * The operator's logo tile (a trademark of its owner, see brand/NOTICE.md). Falls back to
       * the neutral mark for brands without a logo.
       */
      readonly kind: 'logo';
      readonly brand: PasOperatorBrand;
    }
  | {
      readonly kind: 'neutral';
      readonly brand: PasOperatorBrand;
      /** Drawn on the surface colour. `true` by default. */
      readonly raised?: boolean;
    };
