import type { ButtonUiModel } from './models/buttonUiModel.js';
import { ButtonFilled, ButtonQuiet } from './variants/ButtonVariants.js';

/** The system's button. `onPress` fires only while the model is enabled. */
export function PasButton({ model, onPress }: { model: ButtonUiModel; onPress: () => void }) {
  return model.kind === 'quiet' ? <ButtonQuiet model={model} onPress={onPress} /> : <ButtonFilled model={model} onPress={onPress} />;
}
