import type { ButtonUiModel } from '../models/buttonUiModel.js';
import { buttonPrimitive, linkPrimitive } from '../primitives/buttonPrimitive.js';

type OnClick = (e: Event) => void;

export const buttonAction = (model: Extract<ButtonUiModel, { kind: 'button' }>, onClick: OnClick) => buttonPrimitive({ ...model, onClick });

export const buttonLink = (model: Extract<ButtonUiModel, { kind: 'link' }>, onClick: OnClick) => linkPrimitive({ ...model, onClick });
