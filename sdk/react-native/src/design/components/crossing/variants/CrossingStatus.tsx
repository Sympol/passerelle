import { useColors, withAlpha } from '../../../foundation/theme.js';
import { PasAlpha, PasDuration, PasSize } from '../../../tokens/tokens.generated.js';
import type { CrossingUiModel } from '../models/crossingUiModel.js';
import { CrossingPrimitive } from '../primitives/CrossingPrimitive.js';

/** Waiting: slate, the minor bank faint and breathing. Joined: green. Parted: red, apart. Faded: grey. */
export function CrossingStatus({ model }: { model: CrossingUiModel }) {
  const c = useColors();
  const { major, minor } = {
    waiting: { major: c.pending, minor: withAlpha(c.pending, PasAlpha.crossingWaiting) },
    joined: { major: c.success, minor: c.success },
    parted: { major: c.danger, minor: withAlpha(c.danger, PasAlpha.crossingParted) },
    faded: { major: c.lineStrong, minor: c.lineStrong },
  }[model.state];
  return (
    <CrossingPrimitive
      major={major}
      minor={minor}
      parted={model.state === 'parted'}
      breathing={model.state === 'waiting'}
      breatheLow={PasAlpha.breatheLow}
      width={PasSize.crossing}
      changeMs={PasDuration.crossing}
      breatheMs={PasDuration.breathe}
      label={model.accessibilityLabel}
    />
  );
}
