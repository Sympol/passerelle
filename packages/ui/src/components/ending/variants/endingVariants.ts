import { html } from 'lit';
import type { Ending } from '../../../endings.js';
import type { IconName } from '../../icon.js';
import type { EndingUiModel } from '../models/endingUiModel.js';
import { endingPrimitive } from '../primitives/endingPrimitive.js';
import '../../icon.js';

/** The same icons as the status badges: the outcome reads without colour. */
const OUTCOME: Record<Ending['tone'], IconName> = { success: 'check', danger: 'close', pending: 'clock' };

export const endingMark = ({ suffix, ending }: EndingUiModel) =>
  endingPrimitive({ suffix, ending, outcome: html`<pas-icon class="outcome" name=${OUTCOME[ending.tone]}></pas-icon>` });
