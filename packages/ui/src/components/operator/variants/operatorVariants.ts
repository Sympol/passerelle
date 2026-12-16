import { BRAND_LOGOS } from '../../../internal/brand-logos.generated.js';
import type { OperatorUiModel } from '../models/operatorUiModel.js';
import { logoMarkPrimitive, operatorPrimitive, symbolMarkPrimitive } from '../primitives/operatorPrimitive.js';

/** Logos drawn with their own shape, never clipped to the tile (see operator.styles.ts). */
const OWN_SHAPE = new Set(['orange_money', 'wave']);

export const operatorNeutral = ({ name, color, compact }: OperatorUiModel) =>
  operatorPrimitive({ mark: symbolMarkPrimitive({ color }), name, hideName: compact });

export const operatorLogo = (model: OperatorUiModel) => {
  const src = BRAND_LOGOS[model.brand];
  if (!src) return operatorNeutral(model);
  return operatorPrimitive({ mark: logoMarkPrimitive({ src, ownShape: OWN_SHAPE.has(model.brand) }), name: model.name, hideName: model.compact });
};
