import type { ChoiceUiModel } from '../models/choiceUiModel.js';
import { choicePrimitive } from '../primitives/choicePrimitive.js';

type OnChange = (e: Event) => void;

const tiles = (model: ChoiceUiModel, named: boolean) => model.options.map((o) => ({ ...o, named, checked: o.value === model.value }));

export const choiceNamed = (model: Extract<ChoiceUiModel, { kind: 'named' }>, onChange: OnChange) =>
  choicePrimitive({ label: model.label, className: model.corner, tiles: tiles(model, true), onChange });

export const choiceIcons = (model: Extract<ChoiceUiModel, { kind: 'icons' }>, onChange: OnChange) =>
  choicePrimitive({ label: model.label, className: `icons ${model.corner}`, tiles: tiles(model, false), onChange });
