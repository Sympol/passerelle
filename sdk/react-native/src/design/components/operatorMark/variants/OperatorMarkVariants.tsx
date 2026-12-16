import { useColors, wellColor } from '../../../foundation/theme.js';
import { PasOperatorColors, PasShapes, PasSize } from '../../../tokens/tokens.generated.js';
import type { PasOperatorBrand } from '../models/operatorMarkUiModel.js';
import { LogoTilePrimitive, SymbolTilePrimitive } from '../primitives/MarkPrimitives.js';
import { LOGOS } from './operatorMarkStyling.js';

export function OperatorMarkNeutral({ brand, raised = true }: { brand: PasOperatorBrand; raised?: boolean }) {
  const c = useColors();
  return <SymbolTilePrimitive color={PasOperatorColors[brand]} tile={raised ? c.surface : wellColor(c)} size={PasSize.logo} corners={PasShapes.badge} />;
}

export function OperatorMarkLogo({ brand }: { brand: PasOperatorBrand }) {
  const c = useColors();
  const logo = LOGOS[brand];
  if (!logo) return <OperatorMarkNeutral brand={brand} />;
  return <LogoTilePrimitive source={logo.source} size={PasSize.logo} corners={logo.corners} border={logo.bordered ? c.line : undefined} />;
}
